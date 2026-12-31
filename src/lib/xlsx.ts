// A minimal .xlsx writer: one sheet, bold headers, green cells. Exists because
// CSV cannot carry colour. An .xlsx is a zip of XML files; they are stored
// uncompressed here, which is why this needs no dependency.
// Not a general library: add one if formulas, dates or several sheets are ever
// needed.

export interface XlsxCell {
  value: string | number;
  style?: "bold" | "green";
}

const escapeXml = (s: string) =>
  s
    // Control characters are illegal in XML and would make Excel refuse the file.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const RELS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";
const CONTENT = "application/vnd.openxmlformats-officedocument.spreadsheetml";
/** Index into cellXfs in styles.xml below. */
const STYLE_INDEX = { bold: 1, green: 2 } as const;

function sheetXml(rows: readonly XlsxCell[][], widths: readonly number[]): string {
  const cols = widths.map(
    (w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`,
  );
  const body = rows.map((row, r) => {
    const cells = row.map(({ value, style }) => {
      const s = style ? ` s="${STYLE_INDEX[style]}"` : "";
      if (typeof value === "number") return `<c${s}><v>${value}</v></c>`;
      if (!value) return `<c${s}/>`;
      return `<c${s} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
    });
    return `<row r="${r + 1}">${cells.join("")}</row>`;
  });
  return `${HEAD}<worksheet ${MAIN}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols.join("")}</cols><sheetData>${body.join("")}</sheetData></worksheet>`;
}

const STYLES = `${HEAD}<styleSheet ${MAIN}><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF61D836"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/><xf xfId="0" fillId="2" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** The bytes of an .xlsx file. `rows[0]` is the header, frozen when scrolling.
 *  `widths` are in characters, one per column. */
export function toXlsx(
  sheetName: string,
  rows: readonly XlsxCell[][],
  widths: readonly number[],
): Uint8Array<ArrayBuffer> {
  return zip({
    "[Content_Types].xml": `${HEAD}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CONTENT}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${CONTENT}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${CONTENT}.styles+xml"/></Types>`,
    "_rels/.rels": `${HEAD}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${RELS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${HEAD}<workbook ${MAIN} xmlns:r="${RELS}"><sheets><sheet name="${escapeXml(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${HEAD}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${RELS}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${RELS}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": STYLES,
    "xl/worksheets/sheet1.xml": sheetXml(rows, widths),
  });
}

function crc32(bytes: Uint8Array): number {
  let crc = ~0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

/** Little-endian fields, as [value, byte length] pairs. */
function fields(...pairs: [number, 2 | 4][]): number[] {
  return pairs.flatMap(([value, size]) =>
    Array.from({ length: size }, (_, i) => (value >>> (8 * i)) & 0xff),
  );
}

/** An uncompressed ("stored") zip of small text files with ASCII names. */
function zip(files: Record<string, string>): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const DOS_DATE = 0x21; // 1 January 1980, zip's zero: 0 is not a valid date
  const chunks: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  for (const [path, text] of Object.entries(files)) {
    const name = encoder.encode(path);
    const data = encoder.encode(text);
    // Shared by both headers: version, flags, method, time, date, crc, sizes, name, extra.
    const common = fields(
      [20, 2],
      [0, 2],
      [0, 2],
      [0, 2],
      [DOS_DATE, 2],
      [crc32(data), 4],
      [data.length, 4],
      [data.length, 4],
      [name.length, 2],
      [0, 2],
    );
    directory.push(
      Uint8Array.from([
        ...fields([0x02014b50, 4], [20, 2]),
        ...common,
        ...fields([0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]),
        ...name,
      ]),
    );
    const header = Uint8Array.from([...fields([0x04034b50, 4]), ...common, ...name]);
    chunks.push(header, data);
    offset += header.length + data.length;
  }
  const directorySize = directory.reduce((n, d) => n + d.length, 0);
  const count = directory.length;
  const end = Uint8Array.from(
    fields(
      [0x06054b50, 4],
      [0, 2],
      [0, 2],
      [count, 2],
      [count, 2],
      [directorySize, 4],
      [offset, 4],
      [0, 2],
    ),
  );
  const out = new Uint8Array(offset + directorySize + end.length);
  let at = 0;
  for (const chunk of [...chunks, ...directory, end]) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}
