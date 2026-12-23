// Runner mode (?pair=runner): dbify with no window of its own, for PairPal in Accord.
// The embedding page sends SQL over postMessage; it runs here, in the host's browser, on a
// database that starts with the Naija Mart sample tables. Same protocol as pycode and arr:
//
//   parent → runner  { pp: 1, type: 'hello', options?: { engine: 'sqlite'|'duckdb'|'postgres' } }
//                    { pp: 1, type: 'run', id, code }
//                    { pp: 1, type: 'stop' }   { pp: 1, type: 'reset' }
//                    { pp: 1, type: 'file', name, data: Uint8Array }  (CSV/Excel/JSON → a new table)
//   runner → parent  { pp: 1, type: 'ready', app, lang, version, features }
//                    { pp: 1, type: 'stream', id, name, text }
//                    { pp: 1, type: 'display', id, data: { mime: value }, metadata? }
//                      tables use 'application/vnd.pair.table+json': { sql, columns, rows, totalRows, truncated, ms }
//                    { pp: 1, type: 'error', id, ename, evalue }
//                    { pp: 1, type: 'status', text }
//                    { pp: 1, type: 'done', id, ok, ms }
import { createEngine, ENGINE_META, type Engine, type EngineId, type TableData, type TableInfo } from '../engines';
import { displayValue } from '../engines/common';
import { explainError } from '../lib/friendly-errors';
import { parseFile } from '../lib/import-file';
import { leadingKeyword } from '../engines/sql-split';
import sample from '../lessons/naija-mart.json';

const MAX_ROWS = 500;

let parentOrigin: string | null = null;
let engineId: EngineId = 'sqlite';
let engine: Engine | null = null;
let starting: Promise<Engine> | null = null;
let schema: TableInfo[] = [];
const queue: { id: string; code: string }[] = [];
let running = false;

function post(msg: Record<string, unknown>) {
  if (parentOrigin) window.parent.postMessage({ pp: 1, ...msg }, parentOrigin);
}

function start(): Promise<Engine> {
  return (starting ??= (async () => {
    const e = await createEngine(engineId);
    await e.init(null);
    await e.createTables(sample.tables as TableData[]);
    schema = await e.schema();
    engine = e;
    return e;
  })());
}

async function restart(note: string) {
  const old = engine;
  engine = null;
  starting = null;
  await old?.close().catch(() => {});
  await start();
  post({ type: 'status', text: note });
}

async function runOne(id: string, code: string) {
  const e = await start();
  const t0 = performance.now();
  let ok = true;
  const results = await e.run(code);
  for (const r of results) {
    if (r.error) {
      ok = false;
      const f = explainError(engineId, r.error, schema, r.errorPosition);
      post({ type: 'stream', id, name: 'stderr', text: `${r.error}\n` });
      post({ type: 'error', id, ename: 'SQL error', evalue: r.error });
      const hint = [f.message, f.hint].filter(Boolean).join(' ');
      if (hint && hint !== r.error) post({ type: 'display', id, data: { 'text/markdown': hint, 'text/plain': hint }, metadata: { hint: true } });
      break; // the engine stops at the first failing statement
    }
    if (r.result) {
      const rows = r.result.rows.slice(0, MAX_ROWS).map((row) => row.map(displayValue));
      post({
        type: 'display',
        id,
        data: {
          'application/vnd.pair.table+json': { sql: r.sql, columns: r.result.columns, rows, totalRows: r.result.totalRows, truncated: r.result.truncated || r.result.rows.length > MAX_ROWS, ms: Math.round(r.ms) },
          'text/plain': `${r.result.totalRows} row${r.result.totalRows === 1 ? '' : 's'}`,
        },
      });
    } else if (r.rowsAffected !== undefined && /^(insert|update|delete|replace|merge|upsert)$/i.test(leadingKeyword(r.sql))) {
      post({ type: 'stream', id, name: 'stdout', text: `${r.rowsAffected} row${r.rowsAffected === 1 ? '' : 's'} changed.\n` });
    } else {
      post({ type: 'stream', id, name: 'stdout', text: 'Done.\n' });
    }
  }
  // Tables may have been created or dropped: keep the schema current for error hints.
  schema = await e.schema().catch(() => schema);
  return { ok, ms: Math.round(performance.now() - t0) };
}

async function pump() {
  if (running) return;
  running = true;
  while (queue.length) {
    const job = queue.shift()!;
    try {
      const { ok, ms } = await runOne(job.id, job.code);
      post({ type: 'done', id: job.id, ok, ms });
    } catch (err) {
      post({ type: 'error', id: job.id, ename: 'Error', evalue: String((err as Error)?.message ?? err) });
      post({ type: 'done', id: job.id, ok: false, ms: 0 });
    }
  }
  running = false;
}

window.addEventListener('message', async (ev) => {
  if (ev.source !== window.parent) return;
  const m = ev.data;
  if (!m || m.pp !== 1 || typeof m.type !== 'string') return;
  if (m.type === 'hello') {
    parentOrigin ??= ev.origin;
    if (ev.origin !== parentOrigin) return;
    const wanted = m.options?.engine;
    if ((wanted === 'sqlite' || wanted === 'duckdb' || wanted === 'postgres') && wanted !== engineId && !engine && !starting) engineId = wanted;
    await start();
    post({ type: 'ready', app: 'dbify', lang: 'sql', version: ENGINE_META[engineId]?.label ?? engineId, engine: engineId, tables: schema.map((t) => t.name), features: { input: false, interrupt: false } });
    return;
  }
  if (ev.origin !== parentOrigin) return;
  if (m.type === 'run' && typeof m.id === 'string' && typeof m.code === 'string') {
    queue.push({ id: m.id, code: m.code });
    void pump();
  } else if (m.type === 'stop') {
    // SQL engines can't be interrupted mid-query: start a fresh database instead.
    queue.length = 0;
    await restart('The database was restarted with the sample tables.');
  } else if (m.type === 'reset') {
    queue.length = 0;
    await restart('The database was reset to the sample tables.');
  } else if (m.type === 'file' && typeof m.name === 'string' && m.data instanceof Uint8Array) {
    const e = await start();
    const tables = await parseFile(new File([m.data], m.name));
    await e.createTables(tables);
    schema = await e.schema();
    post({ type: 'status', text: `Added ${tables.map((t) => t.name).join(', ')}.` });
  }
});

document.body.innerHTML =
  '<p style="font:13px system-ui;color:#666;padding:12px">dbify is running SQL for PairPal. This window has no controls of its own.</p>';
