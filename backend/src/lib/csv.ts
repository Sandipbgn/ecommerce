const FORMULA_PREFIX_RE = /^[=+\-@]/;

/**
 * Escapes a single CSV cell: converts values to strings, neutralises leading
 * formula characters (=, +, -, @) against spreadsheet injection, doubles
 * internal quotes, and wraps the result in double quotes.
 */
export function escapeCsvCell(value: unknown): string {
  let str: string;
  if (value === null || value === undefined) {
    str = '';
  } else if (value instanceof Date) {
    str = value.toISOString();
  } else if (typeof value === 'object') {
    if ('toNumber' in value && typeof (value as { toNumber: unknown }).toNumber === 'function') {
      str = String((value as { toNumber: () => number }).toNumber());
    } else if (value.toString !== Object.prototype.toString) {
      str = value.toString();
    } else {
      str = JSON.stringify(value);
    }
  } else {
    str = String(value);
  }

  if (FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }

  return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Formats a CSV header line for the given column names.
 */
export function formatCsvHeader(headers: string[]): string {
  return headers.map((h) => escapeCsvCell(h)).join(',');
}

/**
 * Formats data rows as CSV lines (without a header line) using the specified column order.
 */
export function formatCsvRows(rows: Record<string, unknown>[], headers: string[]): string {
  return rows
    .map((row) => headers.map((header) => escapeCsvCell(row[header])).join(','))
    .join('\n');
}

/**
 * Serializes an array of row objects into a CSV string with quoted cells,
 * escaped quotes, and neutralised leading formula characters (=, +, -, @).
 */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) {
    return '';
  }

  const headers: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        headers.push(key);
      }
    }
  }

  return `${formatCsvHeader(headers)}\n${formatCsvRows(rows, headers)}`;
}
