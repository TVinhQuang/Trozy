// These sheets only contain literal text and numbers. Keep ExcelJS for parsing
// uploads and for the room workbook with typed dates, filters and custom styles.
type Sheet = { name: string; rows: unknown[][]; widths?: number[] };
const spreadsheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const xml = (value:unknown) => String(value ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'')
  .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

function worksheet({ rows, widths }: Sheet) {
  const cols = rows[0].map((_, i) => `<col min="${i+1}" max="${i+1}" width="${widths?.[i] ?? 24}" customWidth="1"/>`);
  // Templates, ledger and monthly reports have at most 8 columns.
  if (cols.length > 26 || rows.some(r => r.length !== cols.length)) throw Error('Số cột báo cáo không hợp lệ.');
  const body = rows.map((row,r) => {
    const cells = row.map((value,c) => {
      const ref = String.fromCharCode(65+c) + (r+1);
      if (typeof value === 'number' && Number.isFinite(value)) return `<c r="${ref}"><v>${value}</v></c>`;
      return `<c r="${ref}" s="${r ? 0 : 1}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
    });
    return `<row r="${r+1}">${cells.join('')}</row>`;
  });
  return `<worksheet xmlns="${spreadsheet}"><cols>${cols.join('')}</cols><sheetData>${body.join('')}</sheetData></worksheet>`;
}

export async function reportBytes(sheets:Sheet[]) {
  const {default: Zip} = await import('jszip');
  const zip = new Zip();
  const types = ['<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'];
  const links = (entries:string) => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${entries}</Relationships>`;
  const parts:string[] = [];
  function part(id:string, target:string, kind:string, content:string) {
    zip.file('xl/'+target,content);
    types.push(`<Override PartName="/xl/${target}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${kind}.xml"/>`);
    parts.push(`<Relationship Id="${id}" Type="${relationships}/${kind}" Target="${target}"/>`);
  }
  zip.file('_rels/.rels',links(`<Relationship Id="doc" Type="${relationships}/officeDocument" Target="xl/workbook.xml"/>`));
  part('styles','styles.xml','styles',`<styleSheet xmlns="${spreadsheet}">
    <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
    <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF5"/></patternFill></fill></fills>
    <borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
    <cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>
    <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  const list = sheets.map((sheet,i)=>{
    part('s'+i,'worksheets/sheet'+(i+1)+'.xml','worksheet',worksheet(sheet));
    return `<sheet name="${xml(sheet.name)}" sheetId="${i+1}" r:id="s${i}"/>`;
  });
  zip.file('xl/workbook.xml',`<workbook xmlns="${spreadsheet}" xmlns:r="${relationships}"><sheets>${list.join('')}</sheets></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels',links(parts.join('')));
  types.push('<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>');
  zip.file('[Content_Types].xml',`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${types.join('')}</Types>`);
  return zip.generateAsync({type:'arraybuffer',compression:'DEFLATE'});
}

export async function downloadReport(filename:string, sheets:Sheet[]) {
  const data = await reportBytes(sheets);
  const url=URL.createObjectURL(new Blob([data],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  try {
    const link=document.createElement('a'); link.href=url; link.download=filename; link.click();
  } finally { window.setTimeout(()=>URL.revokeObjectURL(url),60000); }
}
