import type { ScriptLine } from './screenplayParser.ts';

const MAX_INFLATED_BYTES = 50 * 1024 * 1024;

/** Reads a stream to text, aborting once more than `max` bytes are produced (zip-bomb guard). */
async function readCapped(stream: ReadableStream<Uint8Array>, max: number): Promise<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let out = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      throw new Error('Il documento DOCX è troppo grande una volta decompresso.');
    }
    out += decoder.decode(value, { stream: true });
  }
  return out + decoder.decode();
}

/** Reads one entry of a ZIP archive (the .docx container) using the platform's DecompressionStream. */
// shortcut: no ZIP64 or encrypted archives; Word/Pages/Final Draft .docx exports are neither.
export async function readZipEntry(buffer: ArrayBuffer, name: string): Promise<string | null> {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Il file non è un DOCX valido.');
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true);
    const size = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const entry = decoder.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    if (entry === name) {
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = bytes.slice(start, start + size);
      if (method === 0) return decoder.decode(data);
      if (method !== 8) throw new Error('Compressione DOCX non supportata.');
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return await readCapped(stream, MAX_INFLATED_BYTES);
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

const decodeXml = (s: string) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&amp;/g, '&');

const PAGE_HEIGHT = 842;
const LINE = 14;
const TOP = 72;
const LINES_PER_PAGE = Math.floor((PAGE_HEIGHT - 2 * TOP) / LINE);

/**
 * Turns WordprocessingML paragraphs into positioned lines for parseScreenplayLines.
 * Indentation (w:ind) and centring approximate the PDF x position; empty paragraphs keep
 * their vertical gap, which the parser uses to spot character cues.
 */
export function documentXmlToLines(xml: string): ScriptLine[] {
  const lines: ScriptLine[] = [];
  let page = 1;
  let row = 0;
  const body = xml.replace(/<w:del\b[\s\S]*?<\/w:del>/g, ''); // tracked deletions are not script text
  for (const [, inner] of body.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)) {
    if (/<w:br\b[^>]*w:type="page"/.test(inner) || /<w:pageBreakBefore\b(?![^>]*w:val="(?:0|false)")/.test(inner)) {
      if (row) { page++; row = 0; }
    }
    const runs = inner.replace(/<w:tab\/>/g, '<w:t> </w:t>').match(/<w:t\b[^>]*>[^<]*<\/w:t>/g) ?? [];
    const text = decodeXml(runs.map(t => t.replace(/<[^>]+>/g, '')).join('')).replace(/\s+/g, ' ').trim();
    if (row >= LINES_PER_PAGE) { page++; row = 0; }
    if (!text) { row++; continue; }
    const ind = inner.match(/<w:ind\b[^>]*w:(?:left|start)="(-?\d+)"/);
    const centred = /<w:jc\b[^>]*w:val="center"/.test(inner);
    const indentPt = ind ? Number(ind[1]) / 20 : 0;
    const x = TOP + (centred ? Math.max(indentPt, 170) : indentPt);
    lines.push({ text, x, page, top: TOP + row * LINE, height: 12, pageHeight: PAGE_HEIGHT });
    row++;
  }
  return lines;
}

export async function docxToScriptLines(file: Blob): Promise<ScriptLine[]> {
  if (file.size > 25 * 1024 * 1024) throw new Error('Il file supera 25 MB.');
  const xml = await readZipEntry(await file.arrayBuffer(), 'word/document.xml');
  if (!xml) throw new Error('Il file non contiene un documento Word leggibile.');
  return documentXmlToLines(xml);
}
