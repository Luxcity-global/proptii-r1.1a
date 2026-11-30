import { describe, it, expect } from 'vitest';
import { escapeHtml, buildPrintableHtmlReport } from '../safeHtmlExport';
import { isTrustedOrigin } from '../allowedOrigins';

describe('Phase 2 frontend XSS & origin security helpers', () => {
  it('escapes HTML/script payloads in printable property and tenant exports', () => {
    const html = buildPrintableHtmlReport({
      title: 'Tenants Export <script>alert(1)</script>',
      subtitle: 'Generated & verified',
      headers: ['Name', 'Notes'],
      rows: [['<img src=x onerror=alert(1)>', 'Rent "£1,200" & \'fees\'']],
      fallbackFilename: 'tenants-export.html',
    });

    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('<img src=x onerror=alert(1)>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('&quot;£1,200&quot; &amp; &#39;fees&#39;');
    expect(escapeHtml(null)).toBe('');
  });

  it('allows only exact trusted origins and blocks arbitrary .onrender.com subdomains', () => {
    expect(isTrustedOrigin('https://proptii.co')).toBe(true);
    expect(isTrustedOrigin('https://www.proptii.co')).toBe(true);
    expect(isTrustedOrigin('https://proptii-frontend.onrender.com')).toBe(true);

    // Must block attacker subdomains even if VITE_ALLOWED_AUTH_ORIGINS tries a wildcard suffix
    expect(isTrustedOrigin('https://attacker.onrender.com')).toBe(false);
    expect(isTrustedOrigin('https://attacker.onrender.com', '.onrender.com,https://partner.example.com')).toBe(false);
    expect(isTrustedOrigin('https://partner.example.com', '.onrender.com,https://partner.example.com')).toBe(true);
    expect(isTrustedOrigin('null')).toBe(false);
  });
});
