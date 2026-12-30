/* A small .xlsx writer: EC.xlsx([{name, rows}]) → Blob. Cells are numbers or text; the first row is the header. No libraries. */
(function(root){
'use strict';
const T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++){ let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = b => { let c = ~0; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; }, enc = new TextEncoder();
const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const col = i => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
// an uncompressed zip: local headers, central directory, end record
function zip(files){
  const out = [], dir = []; let at = 0; const u = (n, k) => { const a = []; for (let i = 0; i < k; i++) a.push((n >>> (8 * i)) & 255); return a; };
  for (const [name, text] of files){ const nm = enc.encode(name), d = enc.encode(text), h = [...u(20, 2), ...u(0, 2), ...u(0, 2), ...u(0, 2), ...u(33, 2), ...u(crc(d), 4), ...u(d.length, 4), ...u(d.length, 4), ...u(nm.length, 2), ...u(0, 2)];
    out.push(new Uint8Array([0x50, 0x4b, 3, 4, ...h]), nm, d); dir.push(new Uint8Array([0x50, 0x4b, 1, 2, ...u(20, 2), ...h, ...u(0, 2), ...u(0, 2), ...u(0, 2), ...u(0, 4), ...u(at, 4)]), nm); at += 30 + nm.length + d.length; }
  const n = dir.reduce((s, x) => s + x.length, 0); return [...out, ...dir, new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u(files.length, 2), ...u(files.length, 2), ...u(n, 4), ...u(at, 4), 0, 0])]; }
function parts(sheets){
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', N = 'http://schemas.openxmlformats.org/', M = N + 'spreadsheetml/2006/main', R = N + 'officeDocument/2006/relationships';
  const cell = (v, r, c) => v == null || v === '' || (typeof v === 'number' && !isFinite(v)) ? '' : typeof v === 'number' ? `<c r="${col(c)}${r + 1}"><v>${v}</v></c>` : `<c r="${col(c)}${r + 1}" t="inlineStr"${r ? '' : ' s="1"'}><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  return [['[Content_Types].xml', `${X}<Types xmlns="${N}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${N}package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${X}<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${N}package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${X}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, `${X}<worksheet xmlns="${M}"><cols><col min="1" max="${Math.max(1, s.rows[0].length)}" width="16" customWidth="1"/></cols><sheetData>${s.rows.map((r, k) => `<row r="${k + 1}">${r.map((v, c) => cell(v, k, c)).join('')}</row>`).join('')}</sheetData></worksheet>`])]; }
const make = sheets => zip(parts(sheets));
if (typeof module !== 'undefined' && module.exports) module.exports = {make, zip};
else root.EC.zip = zip, root.EC.xlsx = sheets => new Blob(make(sheets), {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
})(typeof window !== 'undefined' ? window : globalThis);
