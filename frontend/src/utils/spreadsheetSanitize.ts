const FORMULA_TRIGGER_PATTERN = /^[=+\-@\t\r\n]/;

/**
 * Neutralizes spreadsheet formula / DDE / control-character injection (MED-02)
 * when writing user-controlled or workbook-controlled strings into Excel cells.
 *
 * Converts `null` / `undefined` to `''`, converts other values via `String(value)`,
 * and prefixes a single leading apostrophe (`'`) if either the raw string or its
 * leading-whitespace-trimmed string starts with `=`, `+`, `-`, `@`, `\t`, `\r`, or `\n`.
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }

  const str = typeof value === 'string' ? value : String(value);
  if (str.length === 0 || str.startsWith("'")) {
    return str;
  }

  if (FORMULA_TRIGGER_PATTERN.test(str) || FORMULA_TRIGGER_PATTERN.test(str.trimStart())) {
    return `'${str}`;
  }

  return str;
}
