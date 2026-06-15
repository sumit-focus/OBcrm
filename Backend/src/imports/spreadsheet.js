// Spreadsheet read/write helper.
//
// Replaces the legacy `xlsx` (SheetJS Community) dependency, which has
// unpatched high-severity prototype-pollution + ReDoS CVEs and no upstream
// fix. Uses `exceljs` (already a dependency) for .xlsx and `papaparse` (also
// already a dependency) for .csv.
//
// Format coverage:
//   .xlsx — full read + write
//   .csv  — full read; write uses comma-separated UTF-8
//   .xls  — REJECTED with a helpful error. Modern Office saves .xlsx by
//           default; users uploading legacy .xls should re-save the file.
//   .ods  — not supported. Same recommendation as .xls.
//
// All callers must pass a Buffer (Node) — file objects with `.buffer` should
// hand the buffer in directly.

const ExcelJS = require('exceljs');
const Papa = require('papaparse');

const LEGACY_FORMAT_MESSAGE =
  'This file format is no longer supported. Open it in Excel / Numbers / Sheets, choose "Save as" and pick `.xlsx` or `.csv`, then upload the new file.';

const detectFormatFromExtension = (filename = '') => {
  const ext = String(filename || '').toLowerCase().split('.').pop();
  if (ext === 'xlsx') return 'xlsx';
  if (ext === 'csv') return 'csv';
  if (ext === 'xls' || ext === 'ods' || ext === 'xlsb') return 'legacy';
  return null;
};

const detectFormatFromBuffer = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return null;
  // .xlsx (and modern Office formats) are ZIP archives — magic bytes 50 4B 03 04.
  if (buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04) {
    return 'xlsx';
  }
  // .xls (BIFF) starts with D0 CF 11 E0 (compound file binary format).
  if (buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0) {
    return 'legacy';
  }
  // Heuristic fallback: looks like text → treat as CSV.
  const sample = buffer.slice(0, Math.min(buffer.length, 4096)).toString('utf8');
  if (/^[\x09\x0a\x0d\x20-\x7e]*$/.test(sample.replace(/[^\x00-\x7f]/g, ''))) {
    return 'csv';
  }
  return null;
};

const cellValueToPrimitive = (value) => {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value;
  // ExcelJS sometimes wraps cell values in `{ richText: [...] }` or `{ formula, result }`.
  if (typeof value === 'object') {
    if (value.text) return value.text;
    if (Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text || '').join('');
    }
    if (Object.prototype.hasOwnProperty.call(value, 'result')) {
      return value.result === null || value.result === undefined ? '' : value.result;
    }
    if (value.error) return `#${value.error}`;
    if (Object.prototype.hasOwnProperty.call(value, 'hyperlink') && value.text) return value.text;
    return '';
  }
  return value;
};

const normalizeHeader = (value) => String(value || '').trim();

const sheetToJson = (worksheet, { defaultValue = '' } = {}) => {
  if (!worksheet) return [];
  const rows = [];
  let headers = [];

  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) {
      headers = row.values
        .slice(1) // ExcelJS row.values is 1-indexed; element 0 is undefined.
        .map((cell) => normalizeHeader(cellValueToPrimitive(cell)));
      return;
    }
    const values = row.values.slice(1);
    const record = {};
    let hasAnyValue = false;
    headers.forEach((header, index) => {
      if (!header) return;
      const raw = cellValueToPrimitive(values[index]);
      record[header] = raw === '' || raw === null || raw === undefined ? defaultValue : raw;
      if (record[header] !== '' && record[header] !== null && record[header] !== undefined) {
        hasAnyValue = true;
      }
    });
    if (hasAnyValue) rows.push(record);
  });

  return rows;
};

const readCsvBuffer = (buffer, { defaultValue = '' } = {}) => {
  const text = buffer.toString('utf8');
  const parsed = Papa.parse(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => normalizeHeader(header),
  });
  // Replace empty strings with the default value so callers don't have to special-case.
  return (parsed.data || []).map((row) =>
    Object.fromEntries(
      Object.entries(row || {}).map(([key, value]) => [
        key,
        value === '' || value === null || value === undefined ? defaultValue : value,
      ])
    )
  );
};

// Reads a workbook buffer (xlsx or csv). Returns `{ sheets, format }` where
// `sheets` is `{ [sheetName]: row[] }`. CSV produces a single sheet named
// `Sheet1`.
const readWorkbookBuffer = async (buffer, { filename, defaultValue = '' } = {}) => {
  const format =
    detectFormatFromExtension(filename) || detectFormatFromBuffer(buffer);

  if (format === 'legacy') {
    const error = new Error(LEGACY_FORMAT_MESSAGE);
    error.code = 'UNSUPPORTED_LEGACY_SPREADSHEET';
    error.statusCode = 415;
    throw error;
  }

  if (format === 'csv') {
    return {
      format: 'csv',
      sheets: { Sheet1: readCsvBuffer(buffer, { defaultValue }) },
    };
  }

  if (format !== 'xlsx') {
    const error = new Error('Unsupported spreadsheet format. Use .xlsx or .csv.');
    error.code = 'UNSUPPORTED_SPREADSHEET';
    error.statusCode = 415;
    throw error;
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheets = {};
  workbook.eachSheet((worksheet) => {
    sheets[worksheet.name] = sheetToJson(worksheet, { defaultValue });
  });
  return { format: 'xlsx', sheets };
};

// Convenience: read the first sheet only and return its rows. Throws on legacy
// formats. CSV is treated as a single sheet.
const readFirstSheetBuffer = async (buffer, options = {}) => {
  const { sheets } = await readWorkbookBuffer(buffer, options);
  const firstName = Object.keys(sheets)[0];
  if (!firstName) return [];
  return sheets[firstName];
};

// Build an xlsx workbook from a list of sections. Each section provides a
// sheetName and an array of plain objects (rows). Header row is auto-derived
// from the first row's keys, in insertion order.
const writeWorkbookBuffer = async (sections = []) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'OBcrms';
  workbook.created = new Date();

  for (const section of sections) {
    const worksheet = workbook.addWorksheet(String(section.sheetName || 'Sheet1').slice(0, 31));
    const rows = Array.isArray(section.sampleRows) ? section.sampleRows : [];
    const columns = Array.isArray(section.columns) && section.columns.length
      ? section.columns
      : Array.from(rows.reduce((set, row) => {
        Object.keys(row || {}).forEach((key) => set.add(key));
        return set;
      }, new Set()));

    worksheet.columns = columns.map((header) => ({
      header,
      key: header,
      width: Math.min(Math.max(header.length + 2, 10), 40),
    }));
    rows.forEach((row) => worksheet.addRow(row));
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
};

module.exports = {
  readWorkbookBuffer,
  readFirstSheetBuffer,
  writeWorkbookBuffer,
  readCsvBuffer,
  detectFormatFromExtension,
  detectFormatFromBuffer,
  LEGACY_FORMAT_MESSAGE,
};
