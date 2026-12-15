/**
 * Minimal RFC 4180 CSV parser (no dependency): comma separator, double-quoted
 * fields, "" as an escaped quote, CRLF or LF line endings, an optional UTF-8
 * byte-order mark, and newlines inside quoted fields. Returns rows as objects
 * keyed by the trimmed, lowercased header, plus the 1-based line number of
 * each row (for the error report).
 */
export type CsvRow = { line: number; values: Record<string, string> };

export class CsvError extends Error {
  constructor(
    message: string,
    public readonly line: number,
  ) {
    super(`Line ${line}: ${message}`);
    this.name = "CsvError";
  }
}

export function parseCsv(text: string): { headers: string[]; rows: CsvRow[] } {
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const records: { line: number; fields: string[] }[] = [];
  let field = "";
  let fields: string[] = [];
  let quoted = false;
  let line = 1;
  let recordLine = 1;
  let fieldStarted = false;

  const endField = () => {
    fields.push(field);
    field = "";
    fieldStarted = false;
  };
  const endRecord = () => {
    endField();
    // Skip completely empty lines.
    if (!(fields.length === 1 && fields[0] === "")) records.push({ line: recordLine, fields });
    fields = [];
  };

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        if (ch === "\n") line++;
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      if (fieldStarted && field.trim() !== "") throw new CsvError('unexpected quote inside an unquoted field', line);
      field = "";
      quoted = true;
      fieldStarted = true;
    } else if (ch === ",") {
      endField();
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && input[i + 1] === "\n") i++;
      endRecord();
      line++;
      recordLine = line;
    } else {
      field += ch;
      fieldStarted = true;
    }
  }
  if (quoted) throw new CsvError("unterminated quoted field", recordLine);
  if (field !== "" || fields.length) endRecord();

  if (!records.length) return { headers: [], rows: [] };
  const headers = records[0].fields.map((h) => h.trim().toLowerCase());
  const dup = headers.find((h, i) => h && headers.indexOf(h) !== i);
  if (dup) throw new CsvError(`duplicate column "${dup}"`, records[0].line);
  const rows = records.slice(1).map((r) => {
    if (r.fields.length > headers.length) throw new CsvError(`${r.fields.length} values but only ${headers.length} columns`, r.line);
    const values: Record<string, string> = {};
    headers.forEach((h, i) => {
      if (h) values[h] = (r.fields[i] ?? "").trim();
    });
    return { line: r.line, values };
  });
  return { headers, rows };
}
