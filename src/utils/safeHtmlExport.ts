const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] || ch);
}

export interface PrintableHtmlReportOptions {
  title: string;
  subtitle: string;
  headers: string[];
  rows: Array<Array<string | number | null | undefined>>;
  fallbackFilename: string;
}

export function buildPrintableHtmlReport(options: PrintableHtmlReportOptions): string {
  const safeTitle = escapeHtml(options.title);
  const safeSubtitle = escapeHtml(options.subtitle);
  const thCells = options.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
  const bodyRows = options.rows
    .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
    .join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${safeTitle}</title>
  <style>
    body { font-family: Arial, sans-serif; font-size: 11px; margin: 20px; color: #333; }
    h2 { color: #136C9E; margin-bottom: 4px; }
    p { color: #666; margin-top: 0; font-size: 10px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th { background: #136C9E; color: white; padding: 6px 8px; text-align: left; font-size: 10px; }
    td { padding: 5px 8px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
    tr:nth-child(even) td { background: #f9fafb; }
    @media print { button { display: none; } }
  </style></head><body>
  <h2>${safeTitle}</h2>
  <p>${safeSubtitle}</p>
  <button onclick="window.print()" style="margin-bottom:12px;padding:6px 14px;background:#DC5F12;color:white;border:none;border-radius:6px;cursor:pointer;font-size:12px;">Print / Save as PDF</button>
  <table><thead><tr>${thCells}</tr></thead><tbody>${bodyRows}</tbody></table></body></html>`;
}

export function openPrintableHtmlReport(options: PrintableHtmlReportOptions): void {
  const html = buildPrintableHtmlReport(options);
  const win = window.open('', '_blank');
  if (win) {
    // Prevent reverse-tabnabbing without breaking document.write (noopener returns null on empty tabs)
    win.opener = null;
    win.document.open();
    win.document.write(html);
    win.document.close();
    return;
  }

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = options.fallbackFilename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
