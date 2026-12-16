import mammoth from 'mammoth';
import { marked } from 'marked';
import path from 'node:path';
import { sanitizeDocumentHtml } from './sanitize.js';

export const SUPPORTED_EXTENSIONS = ['.txt', '.md', '.docx'];
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

export class ImportError extends Error {}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** Plain text: blank lines separate paragraphs, single newlines become <br>. */
export function textToHtml(text) {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/** Convert an uploaded file into { title, html } for a new document. */
export async function importFile({ originalname, buffer }) {
  const ext = path.extname(originalname || '').toLowerCase();
  if (!SUPPORTED_EXTENSIONS.includes(ext)) {
    throw new ImportError(`Unsupported file type "${ext || 'none'}". Use ${SUPPORTED_EXTENSIONS.join(', ')}.`);
  }
  let html;
  if (ext === '.docx') {
    try {
      html = (await mammoth.convertToHtml({ buffer })).value;
    } catch {
      throw new ImportError('Could not read that .docx file. Is it a valid Word document?');
    }
  } else {
    const text = buffer.toString('utf8');
    if (text.includes('\u0000')) throw new ImportError('That file looks binary, not text.');
    html = ext === '.md' ? await marked.parse(text) : textToHtml(text);
  }
  const title = path.basename(originalname, ext).trim().slice(0, 200) || 'Imported document';
  return { title, html: sanitizeDocumentHtml(html) };
}
