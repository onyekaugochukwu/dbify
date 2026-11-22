// Function catalogs: what each engine offers, plus the "this is a <other
// engine> function" equivalents used to explain mistakes.
import type { EngineId, FnInfo } from '../../engines/types';
import { COMMON_FUNCTIONS } from './sqlite-docs';

/**
 * Things students think of as functions that PostgreSQL and DuckDB treat as
 * SQL syntax, so they are missing from the engines' own catalogs.
 */
const SYNTAX_FUNCTIONS: FnInfo[] = [
  { name: 'coalesce', kind: 'scalar', signatures: [{ args: 'value, value, …' }], description: 'The first argument that is not NULL.', example: "COALESCE(email, 'no email')" },
  { name: 'nullif', kind: 'scalar', signatures: [{ args: 'value1, value2' }], description: 'NULL if the two values are equal, otherwise value1. Handy to avoid dividing by zero.', example: 'total / NULLIF(count, 0)' },
  { name: 'greatest', kind: 'scalar', signatures: [{ args: 'value, value, …' }], description: 'The largest of the arguments (NULLs are ignored).', example: 'GREATEST(a, b, c)' },
  { name: 'least', kind: 'scalar', signatures: [{ args: 'value, value, …' }], description: 'The smallest of the arguments (NULLs are ignored).', example: 'LEAST(a, b, c)' },
  { name: 'cast', kind: 'scalar', signatures: [{ args: 'value AS type' }], description: 'Converts a value to another type.', example: 'CAST(unit_price AS INTEGER)' },
];

const SQLITE_SYNTAX: FnInfo[] = [SYNTAX_FUNCTIONS[4]];

const WINDOW_FUNCTIONS = new Set(['row_number', 'rank', 'dense_rank', 'percent_rank', 'cume_dist', 'ntile', 'lag', 'lead', 'first_value', 'last_value', 'nth_value']);

export function withExtras(engine: EngineId, fns: FnInfo[]): FnInfo[] {
  const have = new Set(fns.map((f) => f.name));
  const extras = (engine === 'sqlite' ? SQLITE_SYNTAX : SYNTAX_FUNCTIONS).filter((f) => !have.has(f.name));
  return [...fns, ...extras].map((f) => ({
    ...f,
    kind: WINDOW_FUNCTIONS.has(f.name) ? 'window' : f.kind,
    common: COMMON_FUNCTIONS.has(f.name),
  }));
}

/** Prefer the description of the plainest overload (not bytea, "any", VARIADIC…). */
function descriptionScore(args: string): number {
  let s = args.length;
  if (/bytea|"any"|variadic|anyelement|anyarray|interval|internal|tsvector|jsonb?|bit|inet|money/i.test(args)) s += 1000;
  return s;
}

/** Groups one row per overload into one entry per function name. */
export function groupOverloads(
  rows: { name: string; kind: FnInfo['kind']; args: string; ret?: string; description?: string | null; example?: string | null }[],
): FnInfo[] {
  const map = new Map<string, FnInfo>();
  const best = new Map<string, number>();
  for (const r of rows) {
    let f = map.get(r.name);
    if (!f) {
      f = { name: r.name, kind: r.kind, signatures: [] };
      map.set(r.name, f);
    }
    if (!f.signatures.some((s) => s.args === r.args && s.ret === r.ret)) f.signatures.push({ args: r.args, ret: r.ret, description: r.description ?? undefined });
    if (r.description) {
      const score = descriptionScore(r.args);
      if (score < (best.get(r.name) ?? Infinity)) {
        best.set(r.name, score);
        f.description = r.description;
      }
    }
    if (!f.example && r.example) f.example = r.example;
    if (r.kind === 'aggregate' || r.kind === 'window') f.kind = r.kind;
  }
  for (const f of map.values()) f.signatures.sort((a, b) => a.args.length - b.args.length);
  return [...map.values()];
}

/**
 * What to use instead, when a student calls a function the current engine
 * doesn't have. Covers habits from other engines (MySQL, SQL Server, Oracle).
 */
const EQUIVALENTS: Record<string, Partial<Record<EngineId, string>>> = {
  strftime: {
    postgres: "`to_char(order_date, 'YYYY-MM')` to format a date, or `EXTRACT(YEAR FROM order_date)` for one part",
  },
  julianday: {
    postgres: 'subtract the dates: `delivered_date - order_date` gives the number of days',
    duckdb: "`date_diff('day', start_date, end_date)`",
  },
  datetime: { postgres: '`CURRENT_TIMESTAMP`, or `CAST(value AS TIMESTAMP)`', duckdb: '`CURRENT_TIMESTAMP`, or `CAST(value AS TIMESTAMP)`' },
  unixepoch: { postgres: '`EXTRACT(EPOCH FROM value)`', duckdb: '`epoch(value)`' },
  ifnull: { postgres: '`COALESCE(value, fallback)`' },
  isnull: { sqlite: '`IFNULL(value, fallback)` or `COALESCE`', postgres: '`COALESCE(value, fallback)`', duckdb: '`COALESCE(value, fallback)`' },
  nvl: { sqlite: '`COALESCE(value, fallback)`', postgres: '`COALESCE(value, fallback)`', duckdb: '`COALESCE(value, fallback)`' },
  iif: { postgres: '`CASE WHEN condition THEN a ELSE b END`', duckdb: '`IF(condition, a, b)` or `CASE WHEN … END`' },
  if: { postgres: '`CASE WHEN condition THEN a ELSE b END`' },
  group_concat: { postgres: "`STRING_AGG(value, ', ')`" },
  instr: { postgres: '`STRPOS(text, find)` or `POSITION(find IN text)`' },
  charindex: { sqlite: '`INSTR(text, find)`', postgres: '`STRPOS(text, find)`', duckdb: '`INSTR(text, find)`' },
  len: { sqlite: '`LENGTH(text)`', postgres: '`LENGTH(text)`', duckdb: '`LENGTH(text)`' },
  getdate: { sqlite: "`DATETIME('now')` or `CURRENT_TIMESTAMP`", postgres: '`NOW()` or `CURRENT_TIMESTAMP`', duckdb: '`NOW()` or `CURRENT_TIMESTAMP`' },
  sysdate: { sqlite: "`DATETIME('now')`", postgres: '`NOW()`', duckdb: '`NOW()`' },
  now: { sqlite: "`DATETIME('now')` or `CURRENT_TIMESTAMP`" },
  curdate: { sqlite: "`DATE('now')`", postgres: '`CURRENT_DATE`', duckdb: '`CURRENT_DATE`' },
  datediff: {
    sqlite: '`JULIANDAY(end_date) - JULIANDAY(start_date)`',
    postgres: 'subtract the dates: `end_date - start_date`',
    duckdb: "`date_diff('day', start_date, end_date)`",
  },
  dateadd: {
    sqlite: "`DATE(value, '+7 days')`",
    postgres: "`value + INTERVAL '7 days'`",
    duckdb: "`value + INTERVAL 7 DAY`",
  },
  date_add: { sqlite: "`DATE(value, '+7 days')`", postgres: "`value + INTERVAL '7 days'`" },
  date_trunc: { sqlite: "`STRFTIME('%Y-%m-01', value)` for the start of the month, or `DATE(value, 'start of month')`" },
  date_part: { sqlite: "`STRFTIME('%Y', value)` for the year (%m month, %d day)" },
  extract: { sqlite: "`STRFTIME('%Y', value)` for the year (%m month, %d day, %H hour)" },
  to_char: { sqlite: "`STRFTIME('%Y-%m', value)`", duckdb: "`strftime(value, '%Y-%m')` (in DuckDB the date comes first)" },
  date_format: { sqlite: "`STRFTIME('%Y-%m', value)`", postgres: "`to_char(value, 'YYYY-MM')`", duckdb: "`strftime(value, '%Y-%m')`" },
  to_date: { sqlite: "`DATE('2025-01-31')` (dates are text in SQLite)", duckdb: "`strptime(text, '%d/%m/%Y')`, or `CAST('2025-01-31' AS DATE)`" },
  year: { sqlite: "`STRFTIME('%Y', value)`", postgres: '`EXTRACT(YEAR FROM value)`' },
  month: { sqlite: "`STRFTIME('%m', value)`", postgres: '`EXTRACT(MONTH FROM value)`' },
  day: { sqlite: "`STRFTIME('%d', value)`", postgres: '`EXTRACT(DAY FROM value)`' },
  hour: { sqlite: "`STRFTIME('%H', value)`", postgres: '`EXTRACT(HOUR FROM value)`' },
  left: { sqlite: '`SUBSTR(text, 1, n)`' },
  right: { sqlite: '`SUBSTR(text, -n)`' },
  rand: { sqlite: '`RANDOM()`', postgres: '`RANDOM()`', duckdb: '`random()`' },
  regexp_replace: { sqlite: "SQLite has no regular-expression replace; `REPLACE(text, 'find', 'new')` replaces plain text" },
  string_agg: { sqlite: "`GROUP_CONCAT(value, ', ')` (STRING_AGG needs SQLite 3.44 or newer)" },
  to_number: { sqlite: '`CAST(text AS REAL)`', duckdb: '`CAST(text AS DOUBLE)`' },
  convert: { sqlite: '`CAST(value AS type)`', postgres: '`CAST(value AS type)`', duckdb: '`CAST(value AS type)`' },
  top: { sqlite: 'put `LIMIT n` at the end of the query', postgres: 'put `LIMIT n` at the end of the query', duckdb: 'put `LIMIT n` at the end of the query' },
};

const ENGINE_LABEL: Record<EngineId, string> = { sqlite: 'SQLite', duckdb: 'DuckDB', postgres: 'PostgreSQL' };

export function equivalentHint(engine: EngineId, name: string): string | undefined {
  const e = EQUIVALENTS[name.toLowerCase()]?.[engine];
  return e ? `In ${ENGINE_LABEL[engine]}, use ${e}.` : undefined;
}

/** "strftime is a SQLite function" — which other engines have this name. */
export function otherEnginesWith(name: string, engine: EngineId, catalogs: Partial<Record<EngineId, FnInfo[]>>): EngineId[] {
  const n = name.toLowerCase();
  return (Object.keys(catalogs) as EngineId[]).filter((e) => e !== engine && catalogs[e]?.some((f) => f.name === n));
}

/** Splits an argument list on top-level commas: "a, f(b, c), d" → 3 parts. */
export function splitArgs(args: string): string[] {
  const out: string[] = [];
  let depth = 0, cur = '';
  for (const ch of args) {
    if (ch === '(' || ch === '[' || ch === '<') depth++;
    else if (ch === ')' || ch === ']' || ch === '>') depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
