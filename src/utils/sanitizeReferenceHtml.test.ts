import { describe, expect, it } from 'bun:test';
import { sanitizeReferenceHtml } from './sanitizeReferenceHtml';

describe('sanitizeReferenceHtml', () => {
  it('preserves clean semantic editorial tags and tables', () => {
    const input =
      '<article><header><p><strong>Plano 5x5km</strong> em cinco treinos.</p></header>' +
      '<section><h4>Progressão</h4><table><thead><tr><th>Sessão</th><th>Foco</th></tr></thead>' +
      '<tbody><tr><td>01</td><td>Ritmo leve</td></tr></tbody></table></section></article>';

    const sanitized = sanitizeReferenceHtml(input);
    expect(sanitized).toContain('<article>');
    expect(sanitized).toContain('<table>');
    expect(sanitized).toContain('<td>Ritmo leve</td>');
  });

  it('strips scripts, iframes, styles, and inline event handlers', () => {
    const dirty =
      '<article onclick="alert(1)"><script>alert("xss")</script>' +
      '<style>body{display:none}</style><iframe src="https://evil.test"></iframe>' +
      '<p style="color:red" onmouseover="steal()">Seguro</p></article>';

    const sanitized = sanitizeReferenceHtml(dirty);
    expect(sanitized).not.toContain('<script');
    expect(sanitized).not.toContain('alert(');
    expect(sanitized).not.toContain('<style');
    expect(sanitized).not.toContain('<iframe');
    expect(sanitized).not.toContain('onclick');
    expect(sanitized).not.toContain('onmouseover');
    expect(sanitized).not.toContain('style=');
    expect(sanitized).toBe('<article><p>Seguro</p></article>');
  });

  it('returns empty string for empty or null inputs', () => {
    expect(sanitizeReferenceHtml('')).toBe('');
    expect(sanitizeReferenceHtml(null)).toBe('');
    expect(sanitizeReferenceHtml(undefined)).toBe('');
  });
});
