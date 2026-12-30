/**
 * Vision — Strict Allowlist HTML Sanitizer for AI-Generated Goal References
 * Author: saulgabriel
 *
 * Keeps only safe editorial HTML tags and strips scripts, styles, iframes,
 * event handlers, and unsafe URL schemes before rendering in GoalDrawer.
 */

const ALLOWED_TAGS = new Set([
  'article',
  'header',
  'section',
  'h3',
  'h4',
  'p',
  'ul',
  'ol',
  'li',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'dl',
  'dt',
  'dd',
  'strong',
  'em',
  'small',
  'span',
  'div',
  'blockquote',
  'br',
]);

const DROP_WITH_CONTENT_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'noscript',
  'svg',
  'math',
  'template',
  'form',
  'input',
  'textarea',
  'button',
  'select',
]);

function escapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function sanitizeNode(node: Node): string {
  if (node.nodeType === 3) {
    return escapeText(node.textContent ?? '');
  }
  if (node.nodeType !== 1) {
    return '';
  }

  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  if (DROP_WITH_CONTENT_TAGS.has(tag)) {
    return '';
  }

  const childrenHtml = Array.from(el.childNodes).map(sanitizeNode).join('');

  if (!ALLOWED_TAGS.has(tag)) {
    return childrenHtml;
  }

  if (tag === 'br') {
    return '<br />';
  }

  // Strip all attributes so no inline styles, classes, or on* handlers can pass
  return `<${tag}>${childrenHtml}</${tag}>`;
}

/**
 * Fallback sanitizer for non-DOM environments (e.g. unit tests without jsdom).
 */
function sanitizeWithoutDom(raw: string): string {
  let cleaned = raw;

  for (const tag of DROP_WITH_CONTENT_TAGS) {
    const blockRegex = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi');
    const selfRegex = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    cleaned = cleaned.replace(blockRegex, '').replace(selfRegex, '');
  }

  // Remove HTML comments
  cleaned = cleaned.replace(/<!--[\s\S]*?-->/g, '');

  // Strip disallowed tags and strip all attributes from allowed tags
  cleaned = cleaned.replace(/<\/?([a-z0-9-]+)(?:\s[^>]*)?\/?>/gi, (match, rawTag: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return '';
    if (tag === 'br') return '<br />';
    const isClosing = match.startsWith('</');
    return isClosing ? `</${tag}>` : `<${tag}>`;
  });

  return cleaned.trim();
}

/**
 * Sanitizes an AI-generated HTML fragment using a strict tag allowlist.
 * Returns an empty string if the input contains no safe content.
 */
export function sanitizeReferenceHtml(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  if (typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(trimmed, 'text/html');
      const output = Array.from(doc.body.childNodes)
        .map(sanitizeNode)
        .join('')
        .trim();
      return output;
    } catch {
      return sanitizeWithoutDom(trimmed);
    }
  }

  return sanitizeWithoutDom(trimmed);
}
