// Short, beginner-friendly descriptions of SQLite's built-in functions.
// SQLite can list its functions but has no descriptions, so these are written
// by hand. Each entry: argument lists, return type, description, example.

export interface DocEntry {
  sigs: string[];
  ret?: string;
  d: string;
  ex?: string;
  kind?: 'scalar' | 'aggregate' | 'window';
}

export const SQLITE_DOCS: Record<string, DocEntry> = {
  // ---- aggregates ----
  count: { sigs: ['*', 'x', 'DISTINCT x'], ret: 'integer', d: 'Number of rows (COUNT(*)) or of non-NULL values of x.', ex: 'COUNT(*)', kind: 'aggregate' },
  sum: { sigs: ['x'], ret: 'number', d: 'Total of the non-NULL values. NULL if every value is NULL.', ex: 'SUM(quantity * unit_price)', kind: 'aggregate' },
  total: { sigs: ['x'], ret: 'real', d: 'Like SUM, but returns 0.0 instead of NULL when there are no values.', ex: 'TOTAL(amount)', kind: 'aggregate' },
  avg: { sigs: ['x'], ret: 'real', d: 'Average of the non-NULL values.', ex: 'AVG(unit_price)', kind: 'aggregate' },
  min: { sigs: ['x', 'x, y, …'], d: 'With one argument: smallest value in the group. With several: the smallest of the arguments.', ex: 'MIN(unit_price)', kind: 'aggregate' },
  max: { sigs: ['x', 'x, y, …'], d: 'With one argument: largest value in the group. With several: the largest of the arguments.', ex: 'MAX(order_date)', kind: 'aggregate' },
  group_concat: { sigs: ['x', 'x, separator'], ret: 'text', d: 'Joins the values in a group into one text, separated by commas (or your separator).', ex: "GROUP_CONCAT(name, ', ')", kind: 'aggregate' },
  string_agg: { sigs: ['x, separator'], ret: 'text', d: 'Joins the values in a group into one text with a separator. Same as GROUP_CONCAT.', ex: "STRING_AGG(name, ', ')", kind: 'aggregate' },
  median: { sigs: ['x'], ret: 'real', d: 'Middle value of the group.', kind: 'aggregate' },

  // ---- window functions ----
  row_number: { sigs: [''], ret: 'integer', d: 'Numbers the rows 1, 2, 3… within each window partition.', ex: 'ROW_NUMBER() OVER (ORDER BY order_date)', kind: 'window' },
  rank: { sigs: [''], ret: 'integer', d: 'Rank within the partition. Ties share a rank and leave gaps (1, 1, 3).', ex: 'RANK() OVER (PARTITION BY category ORDER BY unit_price DESC)', kind: 'window' },
  dense_rank: { sigs: [''], ret: 'integer', d: 'Rank within the partition without gaps after ties (1, 1, 2).', ex: 'DENSE_RANK() OVER (ORDER BY score DESC)', kind: 'window' },
  percent_rank: { sigs: [''], ret: 'real', d: 'Relative rank from 0 to 1 within the partition.', kind: 'window' },
  cume_dist: { sigs: [''], ret: 'real', d: 'Fraction of rows in the partition up to and including this one.', kind: 'window' },
  ntile: { sigs: ['n'], ret: 'integer', d: 'Splits the partition into n roughly equal groups and gives each row its group number.', ex: 'NTILE(4) OVER (ORDER BY amount)', kind: 'window' },
  lag: { sigs: ['x', 'x, offset', 'x, offset, default'], d: 'Value of x from an earlier row in the window (the previous row by default).', ex: 'LAG(amount) OVER (ORDER BY paid_at)', kind: 'window' },
  lead: { sigs: ['x', 'x, offset', 'x, offset, default'], d: 'Value of x from a later row in the window (the next row by default).', ex: 'LEAD(amount) OVER (ORDER BY paid_at)', kind: 'window' },
  first_value: { sigs: ['x'], d: 'Value of x in the first row of the window frame.', kind: 'window' },
  last_value: { sigs: ['x'], d: 'Value of x in the last row of the window frame.', kind: 'window' },
  nth_value: { sigs: ['x, n'], d: 'Value of x in the n-th row of the window frame.', kind: 'window' },

  // ---- NULL handling and comparison ----
  coalesce: { sigs: ['x, y, …'], d: 'The first argument that is not NULL.', ex: "COALESCE(email, 'no email')" },
  ifnull: { sigs: ['x, y'], d: 'x if it is not NULL, otherwise y. (Same as COALESCE with two arguments.)', ex: 'IFNULL(discount, 0)' },
  nullif: { sigs: ['x, y'], d: 'NULL if x equals y, otherwise x. Handy to avoid dividing by zero.', ex: 'total / NULLIF(count, 0)' },
  iif: { sigs: ['condition, if_true, if_false'], d: 'A short CASE: returns if_true when the condition holds, else if_false.', ex: "IIF(stock > 0, 'in stock', 'sold out')" },
  if: { sigs: ['condition, if_true, if_false'], d: 'Same as IIF.', ex: "IF(stock > 0, 'yes', 'no')" },
  typeof: { sigs: ['x'], ret: 'text', d: "The storage type of x: 'integer', 'real', 'text', 'blob' or 'null'.", ex: 'TYPEOF(unit_price)' },
  likely: { sigs: ['x'], d: 'Returns x unchanged; a hint to the query planner that x is usually true.' },
  unlikely: { sigs: ['x'], d: 'Returns x unchanged; a hint to the query planner that x is usually false.' },
  likelihood: { sigs: ['x, probability'], d: 'Returns x unchanged; tells the planner how likely x is to be true.' },

  // ---- text ----
  length: { sigs: ['x'], ret: 'integer', d: 'Number of characters in a text (or bytes in a blob).', ex: 'LENGTH(name)' },
  octet_length: { sigs: ['x'], ret: 'integer', d: 'Number of bytes needed to store x.' },
  upper: { sigs: ['text'], ret: 'text', d: 'Text in upper case.', ex: 'UPPER(state)' },
  lower: { sigs: ['text'], ret: 'text', d: 'Text in lower case.', ex: 'LOWER(email)' },
  substr: { sigs: ['text, start', 'text, start, length'], ret: 'text', d: 'Part of a text. Positions start at 1.', ex: 'SUBSTR(name, 1, 3)' },
  substring: { sigs: ['text, start', 'text, start, length'], ret: 'text', d: 'Same as SUBSTR.', ex: 'SUBSTRING(name, 1, 3)' },
  trim: { sigs: ['text', 'text, characters'], ret: 'text', d: 'Removes spaces (or the given characters) from both ends.', ex: 'TRIM(name)' },
  ltrim: { sigs: ['text', 'text, characters'], ret: 'text', d: 'Removes spaces (or the given characters) from the start.' },
  rtrim: { sigs: ['text', 'text, characters'], ret: 'text', d: 'Removes spaces (or the given characters) from the end.' },
  replace: { sigs: ['text, find, replace_with'], ret: 'text', d: 'Replaces every occurrence of one text with another.', ex: "REPLACE(phone, ' ', '')" },
  instr: { sigs: ['text, find'], ret: 'integer', d: 'Position of the first occurrence of find in text (0 if not found).', ex: "INSTR(email, '@')" },
  concat: { sigs: ['x, y, …'], ret: 'text', d: 'Joins its arguments into one text, skipping NULLs. (The || operator also joins text.)', ex: "CONCAT(first_name, ' ', last_name)" },
  concat_ws: { sigs: ['separator, x, y, …'], ret: 'text', d: 'Joins its arguments with a separator between them, skipping NULLs.', ex: "CONCAT_WS(', ', city, state)" },
  printf: { sigs: ['format, …'], ret: 'text', d: 'Builds text from a format string, like C printf.', ex: "PRINTF('%.2f', amount)" },
  format: { sigs: ['format, …'], ret: 'text', d: 'Same as PRINTF.', ex: "FORMAT('%s (%d)', name, stock)" },
  char: { sigs: ['code, …'], ret: 'text', d: 'Text made from the given Unicode code points.', ex: 'CHAR(72, 105)' },
  unicode: { sigs: ['text'], ret: 'integer', d: 'Unicode code point of the first character.' },
  quote: { sigs: ['x'], ret: 'text', d: 'x written as an SQL literal (text gets single quotes).' },
  hex: { sigs: ['x'], ret: 'text', d: 'Hexadecimal form of x.' },
  unhex: { sigs: ['text', 'text, ignore'], ret: 'blob', d: 'Blob from a hexadecimal text.' },
  soundex: { sigs: ['text'], ret: 'text', d: 'Sound-alike code for English names.' },
  glob: { sigs: ['pattern, text'], ret: 'integer', d: 'Function form of text GLOB pattern (case-sensitive, * and ? wildcards).' },
  like: { sigs: ['pattern, text', 'pattern, text, escape'], ret: 'integer', d: 'Function form of text LIKE pattern.' },
  zeroblob: { sigs: ['n'], ret: 'blob', d: 'A blob of n zero bytes.' },
  randomblob: { sigs: ['n'], ret: 'blob', d: 'A blob of n random bytes.' },
  unistr: { sigs: ['text'], ret: 'text', d: 'Text with \\uXXXX escapes turned into characters.' },

  // ---- numbers ----
  abs: { sigs: ['x'], d: 'Absolute value (drops the minus sign).', ex: 'ABS(-5)' },
  round: { sigs: ['x', 'x, digits'], ret: 'real', d: 'Rounds to the given number of decimal places (0 by default).', ex: 'ROUND(AVG(unit_price), 2)' },
  random: { sigs: [''], ret: 'integer', d: 'A random 64-bit integer. ORDER BY RANDOM() shuffles rows.', ex: 'ORDER BY RANDOM()' },
  sign: { sigs: ['x'], ret: 'integer', d: '-1, 0 or 1 depending on the sign of x.' },
  ceil: { sigs: ['x'], d: 'Rounds up to the next whole number.', ex: 'CEIL(4.2)' },
  ceiling: { sigs: ['x'], d: 'Same as CEIL.' },
  floor: { sigs: ['x'], d: 'Rounds down to the whole number below.', ex: 'FLOOR(4.8)' },
  trunc: { sigs: ['x'], d: 'Drops the decimal part.', ex: 'TRUNC(4.8)' },
  mod: { sigs: ['x, y'], d: 'Remainder after dividing x by y. Same as x % y.', ex: 'MOD(10, 3)' },
  pow: { sigs: ['x, y'], ret: 'real', d: 'x raised to the power y.', ex: 'POW(2, 10)' },
  power: { sigs: ['x, y'], ret: 'real', d: 'Same as POW.' },
  sqrt: { sigs: ['x'], ret: 'real', d: 'Square root.', ex: 'SQRT(16)' },
  exp: { sigs: ['x'], ret: 'real', d: 'e raised to the power x.' },
  ln: { sigs: ['x'], ret: 'real', d: 'Natural logarithm.' },
  log: { sigs: ['x', 'base, x'], ret: 'real', d: 'Logarithm base 10, or in the given base.' },
  log10: { sigs: ['x'], ret: 'real', d: 'Logarithm base 10.' },
  log2: { sigs: ['x'], ret: 'real', d: 'Logarithm base 2.' },
  pi: { sigs: [''], ret: 'real', d: 'The number π.' },
  sin: { sigs: ['radians'], ret: 'real', d: 'Sine.' },
  cos: { sigs: ['radians'], ret: 'real', d: 'Cosine.' },
  tan: { sigs: ['radians'], ret: 'real', d: 'Tangent.' },
  asin: { sigs: ['x'], ret: 'real', d: 'Arc sine, in radians.' },
  acos: { sigs: ['x'], ret: 'real', d: 'Arc cosine, in radians.' },
  atan: { sigs: ['x'], ret: 'real', d: 'Arc tangent, in radians.' },
  atan2: { sigs: ['y, x'], ret: 'real', d: 'Angle of the point (x, y), in radians.' },
  sinh: { sigs: ['x'], ret: 'real', d: 'Hyperbolic sine.' },
  cosh: { sigs: ['x'], ret: 'real', d: 'Hyperbolic cosine.' },
  tanh: { sigs: ['x'], ret: 'real', d: 'Hyperbolic tangent.' },
  asinh: { sigs: ['x'], ret: 'real', d: 'Inverse hyperbolic sine.' },
  acosh: { sigs: ['x'], ret: 'real', d: 'Inverse hyperbolic cosine.' },
  atanh: { sigs: ['x'], ret: 'real', d: 'Inverse hyperbolic tangent.' },
  degrees: { sigs: ['radians'], ret: 'real', d: 'Converts radians to degrees.' },
  radians: { sigs: ['degrees'], ret: 'real', d: 'Converts degrees to radians.' },

  // ---- dates and times (SQLite stores them as text) ----
  date: { sigs: ['time_value, modifier, …'], ret: 'text', d: "Date as 'YYYY-MM-DD'. Modifiers shift it, e.g. '+7 days', 'start of month'.", ex: "DATE(order_date, '+7 days')" },
  time: { sigs: ['time_value, modifier, …'], ret: 'text', d: "Time as 'HH:MM:SS'.", ex: "TIME('now')" },
  datetime: { sigs: ['time_value, modifier, …'], ret: 'text', d: "Date and time as 'YYYY-MM-DD HH:MM:SS'.", ex: "DATETIME('now', 'localtime')" },
  julianday: { sigs: ['time_value, modifier, …'], ret: 'real', d: 'Days since noon, 24 November 4714 BC. Subtract two to get the days between dates.', ex: 'JULIANDAY(delivered) - JULIANDAY(order_date)' },
  unixepoch: { sigs: ['time_value, modifier, …'], ret: 'integer', d: 'Seconds since 1970-01-01.', ex: "UNIXEPOCH('now')" },
  strftime: { sigs: ['format, time_value, modifier, …'], ret: 'text', d: "Formats a date: %Y year, %m month, %d day, %H hour, %w weekday (0 = Sunday).", ex: "STRFTIME('%Y-%m', order_date)" },
  timediff: { sigs: ['time_a, time_b'], ret: 'text', d: 'The time between two dates, written like +0001-02-03 04:05:06.000.' },
  current_date: { sigs: [''], ret: 'text', d: "Today's date (UTC). Usually written without brackets: CURRENT_DATE." },
  current_time: { sigs: [''], ret: 'text', d: 'Current time (UTC). Usually written without brackets.' },
  current_timestamp: { sigs: [''], ret: 'text', d: 'Current date and time (UTC). Usually written without brackets.' },

  // ---- JSON ----
  json: { sigs: ['text'], ret: 'text', d: 'Checks and minifies JSON text.' },
  json_extract: { sigs: ['json, path, …'], d: "Value at a path inside JSON, e.g. '$.address.city'. The -> and ->> operators do the same.", ex: "JSON_EXTRACT(data, '$.city')" },
  json_array: { sigs: ['x, …'], ret: 'text', d: 'A JSON array of the arguments.', ex: "JSON_ARRAY(1, 'two')" },
  json_object: { sigs: ['key, value, …'], ret: 'text', d: 'A JSON object from key/value pairs.', ex: "JSON_OBJECT('name', name, 'price', unit_price)" },
  json_array_length: { sigs: ['json', 'json, path'], ret: 'integer', d: 'Number of items in a JSON array.' },
  json_type: { sigs: ['json', 'json, path'], ret: 'text', d: "Type of a JSON value: 'object', 'array', 'text', 'integer'…" },
  json_valid: { sigs: ['text'], ret: 'integer', d: '1 if the text is valid JSON, otherwise 0.' },
  json_insert: { sigs: ['json, path, value, …'], ret: 'text', d: 'Adds values to JSON without overwriting existing ones.' },
  json_replace: { sigs: ['json, path, value, …'], ret: 'text', d: 'Overwrites existing values in JSON.' },
  json_set: { sigs: ['json, path, value, …'], ret: 'text', d: 'Adds or overwrites values in JSON.' },
  json_remove: { sigs: ['json, path, …'], ret: 'text', d: 'Removes values from JSON.' },
  json_patch: { sigs: ['json, patch'], ret: 'text', d: 'Merges one JSON object into another.' },
  json_quote: { sigs: ['x'], ret: 'text', d: 'x as a JSON value.' },
  json_group_array: { sigs: ['x'], ret: 'text', d: 'Aggregate: a JSON array of all values in the group.', kind: 'aggregate' },
  json_group_object: { sigs: ['key, value'], ret: 'text', d: 'Aggregate: a JSON object built from the group.', kind: 'aggregate' },
  json_pretty: { sigs: ['json', 'json, indent'], ret: 'text', d: 'JSON laid out over several lines for reading.' },
  json_each: { sigs: ['json', 'json, path'], d: 'Table-valued: one row per item of a JSON array or object. Use in FROM.' },
  json_tree: { sigs: ['json', 'json, path'], d: 'Table-valued: one row per element anywhere inside the JSON. Use in FROM.' },

  // ---- database info ----
  changes: { sigs: [''], ret: 'integer', d: 'Rows changed by the last INSERT, UPDATE or DELETE.' },
  total_changes: { sigs: [''], ret: 'integer', d: 'Rows changed since the database was opened.' },
  last_insert_rowid: { sigs: [''], ret: 'integer', d: 'rowid of the most recently inserted row.' },
  sqlite_version: { sigs: [''], ret: 'text', d: 'The SQLite version, e.g. 3.54.1.', ex: 'SELECT SQLITE_VERSION()' },
  sqlite_source_id: { sigs: [''], ret: 'text', d: 'Exact source version of the SQLite build.' },
};

/** Functions beginners use most; they are listed first in suggestions. */
export const COMMON_FUNCTIONS = new Set(
  `count sum avg min max round coalesce ifnull nullif upper lower length substr substring trim replace concat
   cast abs ceil floor row_number rank dense_rank lag lead date strftime extract date_trunc date_part to_char
   now string_agg group_concat greatest least iif`.split(/\s+/),
);
