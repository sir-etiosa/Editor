import sanitizeHtml from 'sanitize-html';

/**
 * Document HTML comes from the browser editor and from file imports, so it is
 * untrusted. Keep only the tags the editor can produce; drop scripts, styles
 * and event handlers so a shared document can't run code in a viewer's browser.
 */
const OPTIONS = {
  allowedTags: [
    'p', 'br', 'h1', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'u', 's',
    'ul', 'ol', 'li', 'blockquote', 'code', 'pre', 'hr', 'a',
  ],
  allowedAttributes: { a: ['href', 'target', 'rel'], ol: ['start'] },
  allowedSchemes: ['http', 'https', 'mailto'],
  transformTags: {
    h4: 'h3', h5: 'h3', h6: 'h3',
    a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer nofollow', target: '_blank' }),
  },
};

export function sanitizeDocumentHtml(html) {
  return sanitizeHtml(html ?? '', OPTIONS);
}
