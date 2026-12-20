export interface ExportSource {
  title: string;
  uri: string;
}

export interface ExportSection {
  heading?: string;
  role?: 'user' | 'ai';
  timestamp?: number;
  markdown: string;
  sources?: ExportSource[];
}

export interface ExportDocumentPayload {
  title: string;
  assistantName?: string;
  appVersion?: string;
  sections: ExportSection[];
}

const escapeHtml = (input: string): string =>
  input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const isSafeHttpUrl = (uri: string): boolean => {
  try {
    const u = new URL(uri);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
};

const renderInlineMarkdown = (raw: string): string => {
  let text = escapeHtml(raw);
  // Inline code first using safe placeholders
  const codeTokens: string[] = [];
  text = text.replace(/`([^`\n]+)`/g, (_m, code) => {
    const idx = codeTokens.length;
    codeTokens.push(`<code>${code}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });
  // Markdown links [label](https://...)
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, label, url) => {
    const unescapedUrl = url.replace(/&amp;/g, '&');
    if (!isSafeHttpUrl(unescapedUrl)) return label;
    return `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });
  // Bold & italic
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  text = text.replace(/(^|[^\*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  // Restore inline code
  text = text.replace(/\u0000CODE(\d+)\u0000/g, (_m, idx) => codeTokens[Number(idx)] ?? '');
  return text;
};

const isTableSeparator = (line: string): boolean =>
  /^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/.test(line);

const splitTableRow = (line: string): string[] => {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
};

/**
 * Converts common Markdown (headings, tables, lists, blockquotes, code blocks, inline styles)
 * into clean, XSS-safe semantic HTML compatible with both Microsoft Word and A4 print-to-PDF.
 */
export const markdownToSafeHtml = (markdown: string): string => {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(escapeHtml(lines[i]));
        i++;
      }
      i++; // Skip closing fence
      out.push(`<pre><code>${codeLines.join('\n')}</code></pre>`);
      continue;
    }

    // Horizontal rule
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('<hr />');
      i++;
      continue;
    }

    // Heading
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(4, Math.max(2, headingMatch[1].length + 1));
      out.push(`<h${level}>${renderInlineMarkdown(headingMatch[2].trim())}</h${level}>`);
      i++;
      continue;
    }

    // Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headerCells = splitTableRow(trimmed);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim().length > 0) {
        bodyRows.push(splitTableRow(lines[i]));
        i++;
      }
      const thead = `<thead><tr>${headerCells.map((c) => `<th>${renderInlineMarkdown(c)}</th>`).join('')}</tr></thead>`;
      const tbody = bodyRows.length
        ? `<tbody>${bodyRows
            .map((row) => `<tr>${headerCells.map((_h, idx) => `<td>${renderInlineMarkdown(row[idx] ?? '')}</td>`).join('')}</tr>`)
            .join('')}</tbody>`
        : '';
      out.push(`<table>${thead}${tbody}</table>`);
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(renderInlineMarkdown(lines[i].trim().replace(/^>\s?/, '')));
        i++;
      }
      out.push(`<blockquote>${quoteLines.join('<br />')}</blockquote>`);
      continue;
    }

    // Unordered list
    if (/^[-*•・]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•・]\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInlineMarkdown(lines[i].trim().replace(/^[-*•・]\s+/, ''))}</li>`);
        i++;
      }
      out.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\d+[.)、]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)、]\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInlineMarkdown(lines[i].trim().replace(/^\d+[.)、]\s+/, ''))}</li>`);
        i++;
      }
      out.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // Paragraph (join consecutive plain lines until blank/structural line)
    const paraLines: string[] = [renderInlineMarkdown(trimmed)];
    i++;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith('```') ||
        next.startsWith('#') ||
        next.startsWith('>') ||
        /^[-*•・]\s+/.test(next) ||
        /^\d+[.)、]\s+/.test(next) ||
        /^(?:-{3,}|\*{3,}|_{3,})$/.test(next) ||
        (next.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(renderInlineMarkdown(next));
      i++;
    }
    out.push(`<p>${paraLines.join('<br />')}</p>`);
  }

  return out.join('\n');
};

export const deriveReportTitle = (text: string, fallback = '小家人資料彙整'): string => {
  const lines = text.replace(/\r\n/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const cleaned = line
      .replace(/^#+\s*/, '')
      .replace(/^[-*•・\d.)、]+\s*/, '')
      .replace(/\*\*/g, '')
      .replace(/`/g, '')
      .replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]+/gu, '')
      .trim();
    if (cleaned.length >= 2) {
      return cleaned.length > 26 ? `${cleaned.slice(0, 26)}…` : cleaned;
    }
  }
  return fallback;
};

const sanitizeFileName = (name: string): string =>
  name
    .replace(/[\\/:*?"<>|\r\n]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 48) || 'XiaoJiaRen_Report';

const formatTimestamp = (ts?: number): string => {
  if (!ts) return '';
  return new Date(ts).toLocaleString('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const buildDocumentHtml = (payload: ExportDocumentPayload, forWord = false): string => {
  const assistantName = escapeHtml((payload.assistantName || '小家人').trim());
  const title = escapeHtml(payload.title || '小家人資料彙整報告');
  const exportedAt = escapeHtml(formatTimestamp(Date.now()));
  const versionText = payload.appVersion ? `v${escapeHtml(payload.appVersion)} · ` : '';

  const bodySections = payload.sections
    .map((sec) => {
      const roleTag =
        sec.role === 'user'
          ? `<div class="role role-user">👤 提問${sec.timestamp ? `　<span class="time">${escapeHtml(formatTimestamp(sec.timestamp))}</span>` : ''}</div>`
          : sec.role === 'ai'
            ? `<div class="role role-ai">🏠 ${assistantName}回覆${sec.timestamp ? `　<span class="time">${escapeHtml(formatTimestamp(sec.timestamp))}</span>` : ''}</div>`
            : sec.heading
              ? `<h2 class="sec-title">${escapeHtml(sec.heading)}</h2>`
              : '';

      const safeSources = (sec.sources || []).filter((s) => s && s.uri && isSafeHttpUrl(s.uri));
      const sourcesHtml = safeSources.length
        ? `<div class="sources"><strong>網路參考來源：</strong><ul>${safeSources
            .map(
              (s) =>
                `<li><a href="${escapeHtml(s.uri)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.title || s.uri)}</a></li>`
            )
            .join('')}</ul></div>`
        : '';

      return `<section class="doc-section">${roleTag}<div class="sec-body">${markdownToSafeHtml(sec.markdown)}</div>${sourcesHtml}</section>`;
    })
    .join('\n');

  const wordNs = forWord
    ? ` xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"`
    : '';
  const wordMeta = forWord
    ? `<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->`
    : '';

  return `<!doctype html>
<html lang="zh-Hant-TW"${wordNs}>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  ${wordMeta}
  <style>
    @page { size: A4 portrait; margin: 18mm 16mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: ${forWord ? '0' : '24px'};
      background: ${forWord ? '#ffffff' : '#f4f6fb'};
      color: #1e1b2e;
      font-family: "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif;
      font-size: 11pt;
      line-height: 1.68;
    }
    .sheet {
      max-width: ${forWord ? 'none' : '210mm'};
      margin: 0 auto;
      background: #ffffff;
      padding: ${forWord ? '0' : '16mm 15mm'};
      border-radius: ${forWord ? '0' : '10px'};
      box-shadow: ${forWord ? 'none' : '0 4px 20px rgba(0,0,0,0.08)'};
    }
    .doc-header {
      border-bottom: 2px solid #6d28d9;
      padding-bottom: 10px;
      margin-bottom: 16px;
    }
    .doc-kicker {
      font-size: 9pt;
      font-weight: 700;
      color: #6d28d9;
      margin: 0 0 4px;
    }
    .doc-header h1 {
      font-size: 18pt;
      font-weight: 800;
      color: #1e1b2e;
      margin: 0;
      line-height: 1.3;
    }
    .doc-meta {
      font-size: 9pt;
      color: #5b556b;
      margin: 6px 0 0;
    }
    .doc-section {
      margin-bottom: 14px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .role {
      font-size: 9.5pt;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 6px;
      margin-bottom: 6px;
    }
    .role-user { background: #f3efff; color: #4c1d95; }
    .role-ai { background: #f4f6fb; color: #1e293b; border-left: 3px solid #6d28d9; }
    .time { font-weight: 400; color: #64748b; font-size: 8.5pt; }
    .sec-title { font-size: 13pt; color: #4c1d95; margin: 10px 0 6px; }
    h2 { font-size: 13.5pt; color: #2e1065; margin: 14px 0 6px; }
    h3 { font-size: 12pt; color: #4c1d95; margin: 12px 0 5px; }
    h4 { font-size: 11pt; color: #334155; margin: 10px 0 4px; }
    p { margin: 0 0 8px; }
    ul, ol { margin: 4px 0 10px; padding-left: 22px; }
    li { margin-bottom: 3px; }
    blockquote {
      margin: 8px 0;
      padding: 8px 12px;
      border-left: 3px solid #a78bfa;
      background: #f5f3ff;
      color: #3f3654;
    }
    pre {
      margin: 8px 0;
      padding: 10px 12px;
      background: #f4f4f5;
      border: 1px solid #d4d4d8;
      border-radius: 6px;
      font-family: Consolas, Menlo, monospace;
      font-size: 9.5pt;
      white-space: pre-wrap;
      word-break: break-word;
    }
    code {
      font-family: Consolas, Menlo, monospace;
      font-size: 9.5pt;
      background: #f1f0f5;
      padding: 1px 4px;
      border-radius: 3px;
    }
    pre code { background: none; padding: 0; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 10px 0 12px;
      font-size: 10pt;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 6px 8px;
      text-align: left;
      vertical-align: top;
    }
    th {
      background: #f1effa;
      color: #2e1065;
      font-weight: 700;
    }
    hr { border: none; border-top: 1px solid #e2e8f0; margin: 12px 0; }
    a { color: #5b21b6; text-decoration: underline; word-break: break-all; }
    .sources {
      margin-top: 10px;
      padding: 8px 12px;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      background: #f8fafc;
      font-size: 9.5pt;
    }
    .sources ul { margin: 4px 0 0; }
    .doc-footer {
      margin-top: 20px;
      padding-top: 8px;
      border-top: 1px dashed #cbd5e1;
      font-size: 8.5pt;
      color: #64748b;
      text-align: center;
    }
    .print-bar {
      max-width: 210mm;
      margin: 0 auto 14px;
      text-align: right;
    }
    .print-bar button {
      background: #6d28d9;
      color: #fff;
      border: none;
      border-radius: 8px;
      padding: 8px 16px;
      font-size: 10pt;
      font-weight: 700;
      cursor: pointer;
    }
    @media print {
      body { padding: 0; background: #ffffff; }
      .sheet { padding: 0; box-shadow: none; border-radius: 0; }
      .print-bar { display: none !important; }
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    }
  </style>
</head>
<body>
  ${forWord ? '' : '<div class="print-bar"><button type="button" onclick="window.print()">列印 / 另存為 PDF</button></div>'}
  <main class="sheet">
    <header class="doc-header">
      <p class="doc-kicker">${assistantName}・資料彙整文件</p>
      <h1>${title}</h1>
      <p class="doc-meta">匯出時間：${exportedAt}｜本文件於個人裝置本機產生，未上傳至任何開發者伺服器</p>
    </header>
    ${bodySections}
    <footer class="doc-footer">
      ${versionText}© 2026 Cody老爹與AI協作｜AI 彙整內容僅供日常參考，重要醫療、法律與財務資訊請另行核實
    </footer>
  </main>
</body>
</html>`;
};

const triggerBlobDownload = (content: string, mimeType: string, fileName: string): void => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
};

export const exportAsWordDoc = (payload: ExportDocumentPayload): string => {
  const dateTag = new Date().toISOString().slice(0, 10);
  const fileName = `${sanitizeFileName(payload.title)}_${dateTag}.doc`;
  const html = '\uFEFF' + buildDocumentHtml(payload, true);
  triggerBlobDownload(html, 'application/msword;charset=utf-8', fileName);
  return fileName;
};

export const exportAsMarkdown = (payload: ExportDocumentPayload): string => {
  const dateTag = new Date().toISOString().slice(0, 10);
  const fileName = `${sanitizeFileName(payload.title)}_${dateTag}.md`;
  const lines: string[] = [
    `# ${payload.title}`,
    `> 由 ${payload.assistantName || '小家人'} 彙整｜匯出時間：${formatTimestamp(Date.now())}`,
    '',
  ];
  for (const sec of payload.sections) {
    if (sec.role === 'user') {
      lines.push(`### 👤 提問${sec.timestamp ? `（${formatTimestamp(sec.timestamp)}）` : ''}`);
    } else if (sec.role === 'ai') {
      lines.push(`### 🏠 ${payload.assistantName || '小家人'}回覆${sec.timestamp ? `（${formatTimestamp(sec.timestamp)}）` : ''}`);
    } else if (sec.heading) {
      lines.push(`## ${sec.heading}`);
    }
    lines.push(sec.markdown.trim());
    const safeSources = (sec.sources || []).filter((s) => s && s.uri && isSafeHttpUrl(s.uri));
    if (safeSources.length > 0) {
      lines.push('', '**網路參考來源：**');
      for (const s of safeSources) {
        lines.push(`- [${s.title || s.uri}](${s.uri})`);
      }
    }
    lines.push('', '---', '');
  }
  lines.push(`*${payload.appVersion ? `v${payload.appVersion} · ` : ''}© 2026 Cody老爹與AI協作*`);
  triggerBlobDownload(lines.join('\n'), 'text/markdown;charset=utf-8', fileName);
  return fileName;
};

/**
 * Opens a clean A4 printable view so the user can save a crisp Traditional Chinese PDF
 * via the browser's native print dialog. Falls back to downloading a standalone HTML file
 * if the browser blocks popups.
 */
export const exportAsPrintablePdf = (
  payload: ExportDocumentPayload
): { mode: 'print' | 'html-fallback'; fileName?: string } => {
  const html = buildDocumentHtml(payload, false);
  const printWin = window.open('', '_blank', 'width=900,height=720');
  if (printWin) {
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    window.setTimeout(() => {
      try {
        printWin.focus();
        printWin.print();
      } catch {
        // User can also click the top-right print button inside the opened tab
      }
    }, 350);
    return { mode: 'print' };
  }
  const dateTag = new Date().toISOString().slice(0, 10);
  const fileName = `${sanitizeFileName(payload.title)}_${dateTag}.html`;
  triggerBlobDownload(html, 'text/html;charset=utf-8', fileName);
  return { mode: 'html-fallback', fileName };
};
