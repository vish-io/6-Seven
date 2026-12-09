import { File as ExpoFile } from 'expo-file-system';
import { strFromU8, unzipSync } from 'fflate';
import readPdfText from './pdfTextReader';

export const SUPPORTED_EXTENSIONS = [
  'pdf', 'docx', 'epub', 'odt', 'odp', 'ods', 'pptx', 'xlsx',
  'txt', 'md', 'markdown', 'html', 'htm', 'xhtml', 'rtf', 'csv', 'tsv', 'json', 'xml',
];

export const SUPPORTED_FORMATS_LABEL = 'PDF, Word, EPUB, OpenDocument, PowerPoint, Excel, text, Markdown, HTML, RTF, CSV/TSV, JSON and XML';

const MAX_FILE_BYTES = 40 * 1024 * 1024;
const MAX_ARCHIVE_BYTES = 100 * 1024 * 1024;
const MAX_TEXT_CHARACTERS = 2_000_000;

const MIME_EXTENSIONS = {
  'application/pdf': 'pdf',
  'application/epub+zip': 'epub',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.oasis.opendocument.text': 'odt',
  'application/vnd.oasis.opendocument.presentation': 'odp',
  'application/vnd.oasis.opendocument.spreadsheet': 'ods',
  'text/markdown': 'md',
  'text/html': 'html',
  'text/rtf': 'rtf',
  'application/rtf': 'rtf',
  'text/csv': 'csv',
  'text/tab-separated-values': 'tsv',
};

function getExtension(name = '', mimeType = '') {
  const dot = name.lastIndexOf('.');
  if (dot >= 0 && dot < name.length - 1) return name.slice(dot + 1).toLowerCase();
  return MIME_EXTENSIONS[(mimeType || '').toLowerCase()] || '';
}

function decodeEntities(value = '') {
  const named = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
    ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
    hellip: '…', copy: '©', reg: '®', trade: '™', bull: '•', middot: '·',
  };
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z][\da-z]+);/gi, (match, entity) => {
    if (entity[0] === '#') {
      const hex = entity[1]?.toLowerCase() === 'x';
      const codePoint = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (!Number.isFinite(codePoint) || codePoint < 0 || codePoint > 0x10ffff) return match;
      try { return String.fromCodePoint(codePoint); } catch { return match; }
    }
    return named[entity.toLowerCase()] ?? match;
  });
}

function normalizeText(value = '') {
  return value
    .replace(/\u0000/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_TEXT_CHARACTERS);
}

function htmlToText(source = '') {
  const clean = source
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|head)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<(?:br|hr)\b[^>]*\/?\s*>/gi, '\n')
    .replace(/<\/(?:p|div|li|h[1-6]|tr|section|article|blockquote|pre|table|ul|ol|header|footer|text:p|text:h)\s*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return normalizeText(decodeEntities(clean));
}

function markdownToText(source = '') {
  const text = source
    .replace(/```[^\n]*\n([\s\S]*?)```/g, '\n$1\n')
    .replace(/~~~[^\n]*\n([\s\S]*?)~~~/g, '\n$1\n')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/^\s{0,3}\[[^\]]+\]:\s+\S+.*$/gm, '')
    .replace(/^\s{0,3}(?:#{1,6}\s*|>\s?|[-+*]\s+|\d+[.)]\s+)/gm, '')
    .replace(/(`+)(.*?)\1/g, '$2')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_|~~)(.*?)\1/g, '$2')
    .replace(/<[^>]+>/g, ' ');
  return normalizeText(decodeEntities(text));
}

function rtfToText(source = '') {
  const text = source
    .replace(/\{\\\*\\(?:fonttbl|colortbl|stylesheet|info|generator|pict|object|header|footer|filetbl|listtable|listoverridetable)\b[\s\S]*?\}/gi, ' ')
    .replace(/\\u(-?\d+)\??/g, (_match, code) => {
      const value = Number(code);
      return String.fromCharCode(value < 0 ? value + 65536 : value);
    })
    .replace(/\\'([\da-f]{2})/gi, (_match, hex) => String.fromCharCode(Number.parseInt(hex, 16)))
    .replace(/\\(?:par|line|page)\b ?/gi, '\n')
    .replace(/\\tab\b ?/gi, '\t')
    .replace(/\\~|\\-/g, ' ')
    .replace(/\\[a-z]+-?\d* ?/gi, '')
    .replace(/\\[^a-z]/gi, '')
    .replace(/[{}]/g, ' ');
  return normalizeText(decodeEntities(text));
}

function unzipDocument(bytes) {
  let expandedBytes = 0;
  let exceededLimit = false;
  const files = unzipSync(bytes, {
    filter: (entry) => {
      if (entry.originalSize > MAX_ARCHIVE_BYTES || expandedBytes + entry.originalSize > MAX_ARCHIVE_BYTES) {
        exceededLimit = true;
        return false;
      }
      expandedBytes += entry.originalSize;
      return true;
    },
  });
  if (exceededLimit) throw new Error('This archive expands beyond the 100 MB safety limit.');
  return files;
}

function fileText(files, path) {
  return files[path] ? strFromU8(files[path]) : '';
}

function extractXmlRuns(xml, tagPattern = '(?:[\\w.-]+:)?t') {
  const matcher = new RegExp(`<${tagPattern}\\b[^>]*>([\\s\\S]*?)<\\/${tagPattern}\\s*>`, 'gi');
  return [...xml.matchAll(matcher)].map((match) => decodeEntities(match[1])).join(' ');
}

function wordDocumentText(files) {
  const xml = fileText(files, 'word/document.xml');
  if (!xml) throw new Error('The DOCX file has no readable document body.');
  return normalizeText(
    xml
      .replace(/<w:tab\b[^>]*\/?\s*>/gi, '\t')
      .replace(/<w:br\b[^>]*\/?\s*>/gi, '\n')
      .replace(/<\/w:p\s*>/gi, '\n')
      .replace(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/gi, (_match, text) => decodeEntities(text))
      .replace(/<[^>]+>/g, ' '),
  );
}

function archivePath(basePath, href) {
  const decoded = decodeURIComponent((href || '').split('#')[0].split('?')[0]);
  const combined = decoded.startsWith('/') ? decoded.slice(1) : `${basePath}/${decoded}`;
  const parts = [];
  for (const part of combined.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') parts.pop();
    else parts.push(part);
  }
  return parts.join('/');
}

function epubDocument(files) {
  const container = fileText(files, 'META-INF/container.xml');
  const rootfile = container.match(/<rootfile\b[^>]*\bfull-path=["']([^"']+)["']/i)?.[1];
  if (!rootfile || !files[rootfile]) throw new Error('This EPUB is missing its package index.');
  const opf = fileText(files, rootfile);
  const base = rootfile.includes('/') ? rootfile.slice(0, rootfile.lastIndexOf('/')) : '';
  const manifest = new Map();
  for (const tag of opf.match(/<item\b[^>]*>/gi) || []) {
    const id = tag.match(/\bid=["']([^"']+)["']/i)?.[1];
    const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1];
    const mediaType = tag.match(/\bmedia-type=["']([^"']+)["']/i)?.[1] || '';
    if (id && href && (mediaType.includes('html') || /\.(xhtml|html?)$/i.test(href))) manifest.set(id, href);
  }
  const spineIds = [...opf.matchAll(/<itemref\b[^>]*\bidref=["']([^"']+)["'][^>]*\/?\s*>/gi)].map((match) => match[1]);
  const chapterPaths = spineIds.map((id) => manifest.get(id)).filter(Boolean).map((href) => archivePath(base, href));
  const chapters = chapterPaths.length ? chapterPaths : [...manifest.values()].map((href) => archivePath(base, href));
  const text = chapters.map((path) => htmlToText(fileText(files, path))).filter(Boolean).join('\n\n');
  const title = opf.match(/<dc:title\b[^>]*>([\s\S]*?)<\/dc:title>/i)?.[1];
  if (!text) throw new Error('No readable text was found in this EPUB.');
  return { text: normalizeText(text), title: title ? normalizeText(decodeEntities(title)) : '' };
}

function openDocumentText(files) {
  const xml = fileText(files, 'content.xml');
  if (!xml) throw new Error('The OpenDocument file has no readable content.');
  return htmlToText(xml);
}

function presentationText(files) {
  const slides = Object.keys(files)
    .filter((path) => /^ppt\/slides\/slide\d+\.xml$/i.test(path))
    .sort((a, b) => Number(a.match(/slide(\d+)/i)?.[1]) - Number(b.match(/slide(\d+)/i)?.[1]));
  const text = slides.map((path) => fileText(files, path)
    .replace(/<a:br\b[^>]*\/?\s*>/gi, '\n')
    .replace(/<\/a:p\s*>/gi, '\n')
    .replace(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi, (_match, value) => decodeEntities(value))
    .replace(/<[^>]+>/g, ' ')).join('\n\n');
  if (!normalizeText(text)) throw new Error('No slide text was found in this presentation.');
  return normalizeText(text);
}

function spreadsheetText(files) {
  const sharedXml = fileText(files, 'xl/sharedStrings.xml');
  const sharedStrings = [...sharedXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/gi)]
    .map((match) => extractXmlRuns(match[1]));
  const sheets = Object.keys(files)
    .filter((path) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(path))
    .sort((a, b) => Number(a.match(/sheet(\d+)/i)?.[1]) - Number(b.match(/sheet(\d+)/i)?.[1]));
  const rows = [];
  for (const path of sheets) {
    const xml = fileText(files, path);
    for (const row of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/gi)) {
      const cells = [...row[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/gi)].map((cell) => {
        const kind = cell[1].match(/\bt=["']([^"']+)["']/i)?.[1] || '';
        const value = cell[2].match(/<v\b[^>]*>([\s\S]*?)<\/v>/i)?.[1] || '';
        if (kind === 's') return sharedStrings[Number(value)] || '';
        if (kind === 'inlineStr') return extractXmlRuns(cell[2]);
        return decodeEntities(value);
      });
      if (cells.some(Boolean)) rows.push(cells.join(' · '));
    }
  }
  if (!rows.length) throw new Error('No readable cell data was found in this spreadsheet.');
  return normalizeText(rows.join('\n'));
}

function openSpreadsheetText(files) {
  const xml = fileText(files, 'content.xml');
  if (!xml) throw new Error('The OpenDocument spreadsheet has no readable content.');
  const rows = [];
  for (const row of xml.matchAll(/<table:table-row\b[^>]*>([\s\S]*?)<\/table:table-row>/gi)) {
    const cells = [...row[1].matchAll(/<table:(?:table-cell|covered-table-cell)\b([^>]*)>([\s\S]*?)<\/table:(?:table-cell|covered-table-cell)>/gi)]
      .map((cell) => htmlToText(cell[2]) || cell[1].match(/\boffice:value=["']([^"']+)["']/i)?.[1] || '');
    if (cells.some(Boolean)) rows.push(cells.join(' · '));
  }
  if (!rows.length) throw new Error('No readable cell data was found in this spreadsheet.');
  return normalizeText(rows.join('\n'));
}

function flattenJson(value, depth = 0) {
  if (depth > 8) return '';
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map((item) => flattenJson(item, depth + 1)).filter(Boolean).join('\n');
  if (typeof value === 'object') {
    return Object.entries(value).map(([key, item]) => {
      const result = flattenJson(item, depth + 1);
      return result ? `${key}: ${result}` : key;
    }).join('\n');
  }
  return String(value);
}

async function readAssetBytes(asset) {
  if (asset.file && typeof asset.file.arrayBuffer === 'function') {
    return new Uint8Array(await asset.file.arrayBuffer());
  }
  if (typeof fetch === 'function' && asset.uri?.startsWith('blob:')) {
    const response = await fetch(asset.uri);
    if (!response.ok) throw new Error('Could not read the selected file.');
    return new Uint8Array(await response.arrayBuffer());
  }
  return new ExpoFile(asset.uri).bytes();
}

export async function extractDocument(asset) {
  if (!asset?.uri) throw new Error('The selected document could not be opened.');
  if (asset.size && asset.size > MAX_FILE_BYTES) throw new Error('Choose a file smaller than 40 MB.');
  const extension = getExtension(asset.name, asset.mimeType);
  if (!SUPPORTED_EXTENSIONS.includes(extension)) {
    throw new Error(`We can’t read ${extension ? `.${extension}` : 'this file type'} yet. Try PDF, DOCX, EPUB, Office/OpenDocument, or text.`);
  }
  const bytes = await readAssetBytes(asset);
  if (bytes.byteLength > MAX_FILE_BYTES) throw new Error('Choose a file smaller than 40 MB.');

  let text = '';
  let metadataTitle = '';
  if (extension === 'pdf') {
    const result = await readPdfText(asset, bytes);
    text = result.text;
    metadataTitle = result.title;
    if (!text) throw new Error('No selectable text was found. This PDF may be a scan; OCR is not available yet.');
  } else if (['docx', 'epub', 'odt', 'odp', 'ods', 'pptx', 'xlsx'].includes(extension)) {
    const files = unzipDocument(bytes);
    if (extension === 'docx') text = wordDocumentText(files);
    else if (extension === 'epub') {
      const result = epubDocument(files);
      text = result.text;
      metadataTitle = result.title;
    } else if (extension === 'pptx') text = presentationText(files);
    else if (extension === 'xlsx') text = spreadsheetText(files);
    else if (extension === 'ods') text = openSpreadsheetText(files);
    else text = openDocumentText(files);
  } else {
    const source = strFromU8(bytes);
    if (extension === 'md' || extension === 'markdown') text = markdownToText(source);
    else if (extension === 'html' || extension === 'htm' || extension === 'xhtml' || extension === 'xml') text = htmlToText(source);
    else if (extension === 'rtf') text = rtfToText(source);
    else if (extension === 'json') {
      try { text = normalizeText(flattenJson(JSON.parse(source))); }
      catch { throw new Error('This JSON file is not valid.'); }
    } else text = normalizeText(source);
  }

  text = normalizeText(text);
  if (!text) throw new Error('No readable text was found in this document.');
  const baseName = (asset.name || '').replace(/\.[^.]+$/, '').trim();
  return {
    title: metadataTitle || baseName || 'Imported document',
    text,
    extension,
    wordCount: text.split(/\s+/).filter(Boolean).length,
  };
}
