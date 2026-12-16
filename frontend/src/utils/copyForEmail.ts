import type { JSONContent } from '@tiptap/core';
import { markdownToTiptap } from './markdown';
import {
  getDiagramViewPref,
  renderMermaidQueued,
  type DiagramLayout,
  type DiagramTheme,
} from '../extensions/MermaidExtension';
import { svgToPngDataUrl } from './exportDiagram';
import { resolveAssetUrl } from '../api';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const CALLOUT_EMAIL_STYLES: Record<string, { bg: string; border: string }> = {
  note: { bg: '#f0f9ff', border: '#0ea5e9' },
  tip: { bg: '#ecfdf5', border: '#10b981' },
  important: { bg: '#f5f3ff', border: '#8b5cf6' },
  warning: { bg: '#fffbeb', border: '#f59e0b' },
  caution: { bg: '#fff1f2', border: '#f43f5e' },
};

function renderInlineHtml(nodes?: JSONContent[]): string {
  if (!nodes || nodes.length === 0) return '';
  return nodes
    .map((node) => {
      if (node.type === 'hardBreak') return '<br />';
      if (node.type !== 'text') return '';
      let html = escapeHtml(node.text ?? '');
      const marks = node.marks ?? [];
      for (const mark of marks) {
        switch (mark.type) {
          case 'code':
            html = `<code style="background-color:#eef3f9;color:#1b365d;padding:2px 5px;border-radius:4px;font-family:Consolas,'Courier New',monospace;font-size:12.5px;">${html}</code>`;
            break;
          case 'bold':
            html = `<strong style="font-weight:700;">${html}</strong>`;
            break;
          case 'italic':
            html = `<em>${html}</em>`;
            break;
          case 'underline':
            html = `<u>${html}</u>`;
            break;
          case 'strike':
            html = `<s>${html}</s>`;
            break;
          case 'highlight':
            html = `<mark style="background-color:#fef08a;padding:1px 3px;border-radius:2px;">${html}</mark>`;
            break;
          case 'link': {
            const href = escapeHtml(String(mark.attrs?.href ?? ''));
            html = `<a href="${href}" style="color:#1b365d;text-decoration:underline;">${html}</a>`;
            break;
          }
          default:
            break;
        }
      }
      return html;
    })
    .join('');
}

async function imageUrlToDataUrl(url: string): Promise<string> {
  if (!url || url.startsWith('data:')) return url;
  try {
    const res = await fetch(url);
    if (!res.ok) return url;
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => resolve(url);
      reader.readAsDataURL(blob);
    });
  } catch {
    // External cross-origin image: keep original HTTPS URL
    return url;
  }
}

async function renderBlockHtml(
  node: JSONContent,
  docPath: string,
  diagramIdxRef: { count: number },
): Promise<string> {
  switch (node.type) {
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
      const sizes: Record<number, string> = {
        1: 'font-size:24px;margin:20px 0 10px 0;',
        2: 'font-size:19px;margin:18px 0 8px 0;',
        3: 'font-size:16px;margin:14px 0 6px 0;',
        4: 'font-size:14.5px;margin:12px 0 6px 0;',
        5: 'font-size:14px;margin:10px 0 4px 0;',
        6: 'font-size:13.5px;margin:10px 0 4px 0;',
      };
      return `<h${level} style="${sizes[level]}font-weight:700;line-height:1.28;color:#0f172a;">${renderInlineHtml(node.content)}</h${level}>`;
    }

    case 'paragraph': {
      const inner = renderInlineHtml(node.content);
      if (!inner) return '';
      return `<p style="margin:0 0 10px 0;font-size:14px;line-height:1.65;color:#1e293b;">${inner}</p>`;
    }

    case 'horizontalRule':
      return `<hr style="border:none;border-top:1px dashed #cbd5e1;margin:18px 0;" />`;

    case 'bulletList': {
      const items = await Promise.all(
        (node.content ?? []).map(async (li) => {
          const inner = (
            await Promise.all((li.content ?? []).map((c) => renderBlockHtml(c, docPath, diagramIdxRef)))
          ).join('');
          return `<li style="margin:4px 0;font-size:14px;line-height:1.6;color:#1e293b;">${inner.replace(/^<p[^>]*>|<\/p>$/g, '')}</li>`;
        }),
      );
      return `<ul style="margin:8px 0 12px 0;padding-left:22px;">${items.join('')}</ul>`;
    }

    case 'orderedList': {
      const start = Number(node.attrs?.start ?? 1);
      const items = await Promise.all(
        (node.content ?? []).map(async (li) => {
          const blocks = await Promise.all(
            (li.content ?? []).map((c) => renderBlockHtml(c, docPath, diagramIdxRef)),
          );
          const inner = blocks.length === 1 ? blocks[0].replace(/^<p[^>]*>|<\/p>$/g, '') : blocks.join('');
          return `<li style="margin:6px 0;font-size:14px;line-height:1.6;color:#1e293b;">${inner}</li>`;
        }),
      );
      return `<ol start="${start}" style="margin:8px 0 12px 0;padding-left:22px;">${items.join('')}</ol>`;
    }

    case 'taskList': {
      const items = await Promise.all(
        (node.content ?? []).map(async (li) => {
          const checked = Boolean(li.attrs?.checked);
          const box = checked ? '&#9745;' : '&#9744;';
          const textStyle = checked ? 'text-decoration:line-through;color:#64748b;' : 'color:#1e293b;';
          const inner = (
            await Promise.all((li.content ?? []).map((c) => renderBlockHtml(c, docPath, diagramIdxRef)))
          ).join('');
          return `<li style="list-style:none;margin:4px 0;font-size:14px;line-height:1.6;${textStyle}"><span style="color:#1b365d;margin-right:6px;">${box}</span>${inner.replace(/^<p[^>]*>|<\/p>$/g, '')}</li>`;
        }),
      );
      return `<ul style="margin:8px 0 12px 0;padding-left:4px;list-style:none;">${items.join('')}</ul>`;
    }

    case 'blockquote': {
      const inner = (
        await Promise.all((node.content ?? []).map((c) => renderBlockHtml(c, docPath, diagramIdxRef)))
      ).join('');
      return `<blockquote style="margin:12px 0;padding:10px 16px;border-left:4px solid #1b365d;background-color:#eef3f9;border-radius:0 8px 8px 0;font-style:italic;color:#1e293b;">${inner}</blockquote>`;
    }

    case 'calloutBlock': {
      const kind = String(node.attrs?.calloutType ?? 'note').toLowerCase();
      const palette = CALLOUT_EMAIL_STYLES[kind] ?? CALLOUT_EMAIL_STYLES.note;
      const inner = (
        await Promise.all((node.content ?? []).map((c) => renderBlockHtml(c, docPath, diagramIdxRef)))
      ).join('');
      return `<div style="margin:14px 0;padding:12px 16px;border-left:4px solid ${palette.border};background-color:${palette.bg};border-radius:0 10px 10px 0;color:#0f172a;">${inner}</div>`;
    }

    case 'codeBlock': {
      const text = (node.content ?? []).map((n) => n.text ?? '').join('');
      return `<pre style="margin:14px 0;padding:14px 16px;background-color:#0f172a;color:#f1f5f9;border-radius:8px;font-family:Consolas,'Courier New',monospace;font-size:12.5px;line-height:1.5;white-space:pre-wrap;word-break:break-word;"><code>${escapeHtml(text)}</code></pre>`;
    }

    case 'mathBlock': {
      const latex = String(node.attrs?.latex ?? '').trim();
      return `<div style="margin:14px 0;padding:12px 16px;background-color:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;text-align:center;font-family:Cambria,'Times New Roman',serif;font-size:15px;color:#0f172a;">${escapeHtml(latex)}</div>`;
    }

    case 'mermaidBlock': {
      const code = String(node.attrs?.code ?? '').trim();
      diagramIdxRef.count += 1;
      const pref = getDiagramViewPref(code);
      const theme = (node.attrs?.diagramTheme as DiagramTheme | undefined) ?? pref.theme;
      const layout = (node.attrs?.diagramLayout as DiagramLayout | undefined) ?? pref.layout;
      const bgColor = theme === 'dark' ? '#181a1f' : '#ffffff';
      try {
        const rawSvg = await renderMermaidQueued(
          `mmd_email_${diagramIdxRef.count}_${Date.now()}`,
          code,
          theme,
          layout,
          false,
        );
        const pngDataUrl = await svgToPngDataUrl(rawSvg, bgColor, 2);
        return `<div style="margin:16px 0;text-align:center;"><img src="${pngDataUrl}" alt="Diagram ${diagramIdxRef.count}" style="max-width:100%;height:auto;border-radius:8px;border:1px solid #cbd5e1;display:inline-block;" /></div>`;
      } catch {
        return `<pre style="margin:14px 0;padding:12px;background-color:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;font-family:monospace;font-size:12px;">${escapeHtml(code)}</pre>`;
      }
    }

    case 'resizableImage': {
      const rawSrc = String(node.attrs?.src ?? '');
      if (!rawSrc) return '';
      const resolved = resolveAssetUrl(rawSrc, docPath);
      const finalSrc = await imageUrlToDataUrl(resolved);
      const alt = escapeHtml(String(node.attrs?.alt ?? ''));
      const caption = String(node.attrs?.caption ?? '').trim();
      const width = Number(node.attrs?.width ?? 100);
      const align = String(node.attrs?.align ?? 'center');
      const captionHtml = caption
        ? `<div style="margin-top:6px;font-size:12px;color:#64748b;text-align:${align};">${escapeHtml(caption)}</div>`
        : '';
      return `<div style="margin:16px 0;text-align:${align};"><img src="${finalSrc}" alt="${alt}" style="width:${width}%;max-width:100%;height:auto;border-radius:8px;border:1px solid #e2e8f0;display:inline-block;" />${captionHtml}</div>`;
    }

    case 'table': {
      const rows = node.content ?? [];
      if (rows.length === 0) return '';
      const rowHtmls = await Promise.all(
        rows.map(async (row) => {
          const cells = await Promise.all(
            (row.content ?? []).map(async (cell) => {
              const isHeader = cell.type === 'tableHeader';
              const tag = isHeader ? 'th' : 'td';
              const inner = (
                await Promise.all((cell.content ?? []).map((c) => renderBlockHtml(c, docPath, diagramIdxRef)))
              ).join('');
              const cleanInner = inner.replace(/^<p[^>]*>|<\/p>$/g, '');
              const cellStyle = isHeader
                ? 'border:1px solid #cbd5e1;padding:8px 10px;background-color:#f1f5f9;font-weight:600;text-align:left;vertical-align:top;color:#0f172a;font-size:13px;'
                : 'border:1px solid #cbd5e1;padding:8px 10px;text-align:left;vertical-align:top;color:#1e293b;font-size:13px;';
              return `<${tag} style="${cellStyle}">${cleanInner || '&nbsp;'}</${tag}>`;
            }),
          );
          return `<tr>${cells.join('')}</tr>`;
        }),
      );
      return `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;margin:14px 0;border:1px solid #cbd5e1;">${rowHtmls.join('')}</table>`;
    }

    default:
      return '';
  }
}

export async function buildEmailHtml(
  markdown: string,
  docPath: string,
  editorDoc?: JSONContent | null,
): Promise<string> {
  const doc = editorDoc ?? markdownToTiptap(markdown);
  const diagramIdxRef = { count: 0 };
  const parts = await Promise.all(
    (doc.content ?? []).map((block) => renderBlockHtml(block, docPath, diagramIdxRef)),
  );
  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;max-width:780px;line-height:1.6;">${parts.filter(Boolean).join('\n')}</div>`;
}

export async function copyMarkdownForEmail(
  markdown: string,
  docPath: string,
  editorDoc?: JSONContent | null,
): Promise<void> {
  const html = await buildEmailHtml(markdown, docPath, editorDoc);

  // Preferred modern Clipboard API (Chrome, Edge, Safari, modern Firefox)
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      const htmlBlob = new Blob([html], { type: 'text/html' });
      const textBlob = new Blob([markdown], { type: 'text/plain' });
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': htmlBlob,
          'text/plain': textBlob,
        }),
      ]);
      return;
    } catch {
      // Fall through to execCommand fallback (e.g. LibreWolf strict clipboard settings)
    }
  }

  // Universal fallback using off-screen rich selection + execCommand('copy')
  const container = document.createElement('div');
  container.contentEditable = 'true';
  container.innerHTML = html;
  container.style.position = 'fixed';
  container.style.left = '-99999px';
  container.style.top = '0';
  container.style.opacity = '0';
  document.body.appendChild(container);

  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(container);
  selection?.removeAllRanges();
  selection?.addRange(range);

  const ok = document.execCommand('copy');
  selection?.removeAllRanges();
  document.body.removeChild(container);

  if (!ok) {
    throw new Error('Browser blocked clipboard copy. Please allow clipboard access and try again.');
  }
}
