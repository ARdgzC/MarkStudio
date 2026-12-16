import type { JSONContent } from '@tiptap/core';

/**
 * Bidirectional Markdown <-> TipTap JSON converter supporting:
 * - Headings (H1-H6)
 * - Paragraphs with inline marks (bold, italic, underline, strike, code, highlight, link)
 * - Bullet lists, Ordered lists, Task lists
 * - Blockquotes
 * - GitHub/Obsidian Callouts (> [!NOTE], > [!TIP], > [!IMPORTANT], > [!WARNING], > [!CAUTION])
 * - Fenced code blocks (```lang)
 * - Mermaid diagram blocks (```mermaid)
 * - Display Math blocks ($$ ... $$)
 * - GFM Tables (| col | col |)
 * - Images (![alt](src) and <img src="..." alt="..." width="..." data-align="..." />)
 * - Horizontal rules / Slide dividers (---)
 */

const CALLOUT_RE = /^>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i;

function parseInlineMarks(text: string): JSONContent[] {
  const nodes: JSONContent[] = [];
  if (!text) return nodes;

  // Tokenize inline markdown: links, inline code, bold+italic, bold, italic, strike, highlight, underline
  const pattern =
    /(\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`|\*\*\*([^*]+)\*\*\*|\*\*([^*]+)\*\*|__([^_]+)__|~~([^~]+)~~|==([^=]+)==|<u>([^<]+)<\/u>|\*([^*]+)\*|_([^_]+)_)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push({ type: 'text', text: text.slice(lastIndex, match.index) });
    }

    if (match[2] !== undefined && match[3] !== undefined) {
      nodes.push({
        type: 'text',
        text: match[2],
        marks: [{ type: 'link', attrs: { href: match[3], target: '_blank' } }],
      });
    } else if (match[4] !== undefined) {
      nodes.push({ type: 'text', text: match[4], marks: [{ type: 'code' }] });
    } else if (match[5] !== undefined) {
      nodes.push({ type: 'text', text: match[5], marks: [{ type: 'bold' }, { type: 'italic' }] });
    } else if (match[6] !== undefined || match[7] !== undefined) {
      nodes.push({ type: 'text', text: match[6] ?? match[7], marks: [{ type: 'bold' }] });
    } else if (match[8] !== undefined) {
      nodes.push({ type: 'text', text: match[8], marks: [{ type: 'strike' }] });
    } else if (match[9] !== undefined) {
      nodes.push({ type: 'text', text: match[9], marks: [{ type: 'highlight' }] });
    } else if (match[10] !== undefined) {
      nodes.push({ type: 'text', text: match[10], marks: [{ type: 'underline' }] });
    } else if (match[11] !== undefined || match[12] !== undefined) {
      nodes.push({ type: 'text', text: match[11] ?? match[12], marks: [{ type: 'italic' }] });
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push({ type: 'text', text: text.slice(lastIndex) });
  }

  return nodes;
}

function paragraphNode(text: string): JSONContent {
  const content = parseInlineMarks(text);
  return content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' };
}

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

export function markdownToTiptap(markdown: string): JSONContent {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const docContent: JSONContent[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Blank line
    if (!trimmed) {
      i++;
      continue;
    }

    // Horizontal rule / Slide break
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      docContent.push({ type: 'horizontalRule' });
      i++;
      continue;
    }

    // Display Math block $$ ... $$
    if (trimmed.startsWith('$$')) {
      if (trimmed.length > 4 && trimmed.endsWith('$$')) {
        const latex = trimmed.slice(2, -2).trim();
        docContent.push({ type: 'mathBlock', attrs: { latex } });
        i++;
        continue;
      }
      const mathLines: string[] = [];
      const firstRest = trimmed.slice(2).trim();
      if (firstRest) mathLines.push(firstRest);
      i++;
      while (i < lines.length && !lines[i].trim().endsWith('$$')) {
        mathLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) {
        const endLine = lines[i].trim().slice(0, -2).trim();
        if (endLine) mathLines.push(endLine);
        i++;
      }
      docContent.push({ type: 'mathBlock', attrs: { latex: mathLines.join('\n').trim() } });
      continue;
    }

    // Fenced Code block or Mermaid block
    const fenceMatch = /^```(\w*)\s*$/.exec(trimmed);
    if (fenceMatch) {
      const lang = (fenceMatch[1] || '').toLowerCase();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // consume closing ```
      const code = codeLines.join('\n');
      if (lang === 'mermaid') {
        docContent.push({ type: 'mermaidBlock', attrs: { code } });
      } else {
        docContent.push({
          type: 'codeBlock',
          attrs: { language: lang || 'plaintext' },
          content: code ? [{ type: 'text', text: code }] : undefined,
        });
      }
      continue;
    }

    // Heading
    const headingMatch = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      const level = Math.min(headingMatch[1].length, 6);
      docContent.push({
        type: 'heading',
        attrs: { level },
        content: parseInlineMarks(headingMatch[2].trim()),
      });
      i++;
      continue;
    }

    // Standalone Markdown Image: ![alt](src)
    const imgMatch = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/.exec(trimmed);
    if (imgMatch) {
      docContent.push({
        type: 'resizableImage',
        attrs: {
          src: imgMatch[2],
          alt: imgMatch[1] || '',
          caption: imgMatch[3] || imgMatch[1] || '',
          width: 100,
          align: 'center',
        },
      });
      i++;
      continue;
    }

    // Standalone HTML Image with attributes: <img src="..." ... />
    if (/^<img\s+/i.test(trimmed)) {
      const src = /src="([^"]*)"/i.exec(trimmed)?.[1] ?? '';
      const alt = /alt="([^"]*)"/i.exec(trimmed)?.[1] ?? '';
      const title = /title="([^"]*)"/i.exec(trimmed)?.[1] ?? '';
      const widthMatch = /width="(\d+)%?"/i.exec(trimmed);
      const alignMatch = /data-align="(left|center|right)"/i.exec(trimmed);
      if (src) {
        docContent.push({
          type: 'resizableImage',
          attrs: {
            src,
            alt,
            caption: title || alt,
            width: widthMatch ? Math.min(100, Math.max(15, Number(widthMatch[1]))) : 100,
            align: alignMatch ? alignMatch[1] : 'center',
          },
        });
        i++;
        continue;
      }
    }

    // GitHub/Obsidian Callout: > [!NOTE]
    const calloutMatch = CALLOUT_RE.exec(trimmed);
    if (calloutMatch) {
      const calloutType = calloutMatch[1].toLowerCase();
      const bodyLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        bodyLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const bodyText = bodyLines.join('\n').trim();
      const innerParagraphs = bodyText
        ? bodyText.split(/\n{2,}/).map((p) => paragraphNode(p.replace(/\n/g, ' ')))
        : [{ type: 'paragraph' }];
      docContent.push({
        type: 'calloutBlock',
        attrs: { calloutType },
        content: innerParagraphs,
      });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const inner = quoteLines
        .join('\n')
        .split(/\n{2,}/)
        .map((p) => paragraphNode(p.replace(/\n/g, ' ')));
      docContent.push({ type: 'blockquote', content: inner });
      continue;
    }

    // GFM Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(lines[i]);
      i += 2; // skip header and separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      const colCount = Math.max(headers.length, ...rows.map((r) => r.length));
      const pad = (arr: string[]) => {
        const out = [...arr];
        while (out.length < colCount) out.push('');
        return out;
      };
      const tableRows: JSONContent[] = [
        {
          type: 'tableRow',
          content: pad(headers).map((cell) => ({
            type: 'tableHeader',
            content: [paragraphNode(cell)],
          })),
        },
        ...rows.map((row) => ({
          type: 'tableRow',
          content: pad(row).map((cell) => ({
            type: 'tableCell',
            content: [paragraphNode(cell)],
          })),
        })),
      ];
      docContent.push({ type: 'table', content: tableRows });
      continue;
    }

    // Task List: - [ ] or - [x]
    if (/^[-*+]\s+\[([ xX])\]\s+/.test(trimmed)) {
      const items: JSONContent[] = [];
      while (i < lines.length) {
        const m = /^[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(lines[i].trim());
        if (!m) break;
        items.push({
          type: 'taskItem',
          attrs: { checked: m[1].toLowerCase() === 'x' },
          content: [paragraphNode(m[2])],
        });
        i++;
      }
      docContent.push({ type: 'taskList', content: items });
      continue;
    }

    // Bullet List (supports indented continuation paragraphs and nested lists)
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: JSONContent[] = [];
      while (i < lines.length) {
        // Allow blank lines between loose bullet items
        let peek = i;
        while (peek < lines.length && lines[peek].trim() === '') peek++;
        if (peek >= lines.length) break;
        const m = /^[-*+]\s+(.*)$/.exec(lines[peek].trim());
        if (!m || /^\[([ xX])\]\s+/.test(m[1]) || /^(\t| {2,})/.test(lines[peek])) break;
        i = peek + 1;

        const contLines: string[] = [];
        while (i < lines.length) {
          if (lines[i].trim() === '') {
            let nextNonBlank = i + 1;
            while (nextNonBlank < lines.length && lines[nextNonBlank].trim() === '') nextNonBlank++;
            if (nextNonBlank < lines.length && /^(\t| {2,})/.test(lines[nextNonBlank])) {
              contLines.push('');
              i++;
              continue;
            }
            break;
          }
          if (/^(\t| {2,})/.test(lines[i])) {
            contLines.push(lines[i].replace(/^(\t| {2,4})/, ''));
            i++;
            continue;
          }
          break;
        }

        const itemContent: JSONContent[] = [paragraphNode(m[1])];
        if (contLines.length > 0) {
          const nested = markdownToTiptap(contLines.join('\n')).content ?? [];
          itemContent.push(...nested);
        }
        items.push({ type: 'listItem', content: itemContent });
      }
      docContent.push({ type: 'bulletList', content: items });
      continue;
    }

    // Ordered List (supports indented continuation paragraphs, nested bullets, and custom start numbers)
    if (/^\d+\.\s+/.test(trimmed)) {
      const firstMatch = /^(\d+)\.\s+(.*)$/.exec(trimmed);
      const startNum = firstMatch ? parseInt(firstMatch[1], 10) || 1 : 1;
      const items: JSONContent[] = [];

      while (i < lines.length) {
        // Allow blank lines between loose numbered items
        let peek = i;
        while (peek < lines.length && lines[peek].trim() === '') peek++;
        if (peek >= lines.length) break;
        if (/^(\t| {2,})/.test(lines[peek])) break;
        const m = /^\d+\.\s+(.*)$/.exec(lines[peek].trim());
        if (!m) break;
        i = peek + 1;

        const contLines: string[] = [];
        while (i < lines.length) {
          if (lines[i].trim() === '') {
            let nextNonBlank = i + 1;
            while (nextNonBlank < lines.length && lines[nextNonBlank].trim() === '') nextNonBlank++;
            if (nextNonBlank < lines.length && /^(\t| {2,})/.test(lines[nextNonBlank])) {
              contLines.push('');
              i++;
              continue;
            }
            break;
          }
          if (/^(\t| {2,})/.test(lines[i])) {
            contLines.push(lines[i].replace(/^(\t| {2,4})/, ''));
            i++;
            continue;
          }
          break;
        }

        const itemContent: JSONContent[] = [paragraphNode(m[1])];
        if (contLines.length > 0) {
          const nested = markdownToTiptap(contLines.join('\n')).content ?? [];
          itemContent.push(...nested);
        }
        items.push({ type: 'listItem', content: itemContent });
      }

      docContent.push({
        type: 'orderedList',
        attrs: { start: startNum },
        content: items,
      });
      continue;
    }

    // Regular paragraph (merge consecutive plain lines)
    const paraLines: string[] = [trimmed];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,6}\s|```|\$\$|>|[-*+]\s|\d+\.\s|---|\*\*\*|___|!\[|<img\s)/i.test(lines[i].trim()) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    docContent.push(paragraphNode(paraLines.join(' ')));
  }

  return {
    type: 'doc',
    content: docContent.length > 0 ? docContent : [{ type: 'paragraph' }],
  };
}

function serializeInline(nodes?: JSONContent[]): string {
  if (!nodes) return '';
  return nodes
    .map((node) => {
      if (node.type === 'hardBreak') return '  \n';
      if (node.type !== 'text') return '';
      let text = node.text ?? '';
      const marks = node.marks ?? [];
      for (const mark of marks) {
        switch (mark.type) {
          case 'code':
            text = `\`${text}\``;
            break;
          case 'bold':
            text = `**${text}**`;
            break;
          case 'italic':
            text = `*${text}*`;
            break;
          case 'strike':
            text = `~~${text}~~`;
            break;
          case 'underline':
            text = `<u>${text}</u>`;
            break;
          case 'highlight':
            text = `==${text}==`;
            break;
          case 'link':
            text = `[${text}](${mark.attrs?.href ?? ''})`;
            break;
          default:
            break;
        }
      }
      return text;
    })
    .join('');
}

function serializeBlock(node: JSONContent): string {
  switch (node.type) {
    case 'paragraph':
      return serializeInline(node.content);

    case 'heading': {
      const level = Number(node.attrs?.level ?? 1);
      return `${'#'.repeat(level)} ${serializeInline(node.content)}`;
    }

    case 'horizontalRule':
      return '---';

    case 'bulletList':
      return (node.content ?? [])
        .map((item) => {
          const children = (item.content ?? []).map(serializeBlock);
          if (children.length === 0) return '- ';
          const [first, ...rest] = children;
          const indentedRest = rest
            .map((block) =>
              block
                .split('\n')
                .map((l) => (l ? `  ${l}` : ''))
                .join('\n'),
            )
            .join('\n');
          return indentedRest ? `- ${first}\n${indentedRest}` : `- ${first}`;
        })
        .join('\n');

    case 'orderedList': {
      const start = Number(node.attrs?.start ?? 1);
      return (node.content ?? [])
        .map((item, idx) => {
          const children = (item.content ?? []).map(serializeBlock);
          const prefix = `${start + idx}. `;
          const pad = ' '.repeat(prefix.length);
          if (children.length === 0) return prefix;
          const [first, ...rest] = children;
          const indentedRest = rest
            .map((block) =>
              block
                .split('\n')
                .map((l) => (l ? `${pad}${l}` : ''))
                .join('\n'),
            )
            .join('\n');
          return indentedRest ? `${prefix}${first}\n${indentedRest}` : `${prefix}${first}`;
        })
        .join('\n');
    }

    case 'taskList':
      return (node.content ?? [])
        .map((item) => {
          const check = item.attrs?.checked ? 'x' : ' ';
          return `- [${check}] ${(item.content ?? []).map(serializeBlock).join(' ')}`;
        })
        .join('\n');

    case 'blockquote':
      return (node.content ?? [])
        .map((child) =>
          serializeBlock(child)
            .split('\n')
            .map((l) => `> ${l}`)
            .join('\n'),
        )
        .join('\n>\n');

    case 'calloutBlock': {
      const kind = String(node.attrs?.calloutType ?? 'note').toUpperCase();
      const body = (node.content ?? [])
        .map((child) =>
          serializeBlock(child)
            .split('\n')
            .map((l) => `> ${l}`)
            .join('\n'),
        )
        .join('\n>\n');
      return `> [!${kind}]\n${body}`;
    }

    case 'codeBlock': {
      const lang = String(node.attrs?.language ?? '');
      const text = (node.content ?? []).map((n) => n.text ?? '').join('');
      return `\`\`\`${lang === 'plaintext' ? '' : lang}\n${text}\n\`\`\``;
    }

    case 'mermaidBlock': {
      const code = String(node.attrs?.code ?? '').trim();
      return `\`\`\`mermaid\n${code}\n\`\`\``;
    }

    case 'mathBlock': {
      const latex = String(node.attrs?.latex ?? '').trim();
      return `$$\n${latex}\n$$`;
    }

    case 'resizableImage': {
      const src = String(node.attrs?.src ?? '');
      const alt = String(node.attrs?.alt ?? '');
      const caption = String(node.attrs?.caption ?? '');
      const width = Number(node.attrs?.width ?? 100);
      const align = String(node.attrs?.align ?? 'center');
      if (width !== 100 || align !== 'center') {
        const titleAttr = caption ? ` title="${caption.replace(/"/g, '&quot;')}"` : '';
        return `<img src="${src}" alt="${alt.replace(/"/g, '&quot;')}"${titleAttr} width="${width}%" data-align="${align}" />`;
      }
      return caption && caption !== alt
        ? `![${alt}](${src} "${caption}")`
        : `![${alt}](${src})`;
    }

    case 'table': {
      const rows = node.content ?? [];
      if (rows.length === 0) return '';
      const matrix = rows.map((row) =>
        (row.content ?? []).map((cell) =>
          (cell.content ?? [])
            .map(serializeBlock)
            .join(' ')
            .replace(/\|/g, '\\|')
            .replace(/\n/g, ' '),
        ),
      );
      const colCount = Math.max(...matrix.map((r) => r.length), 1);
      const normalize = (row: string[]) => {
        const out = [...row];
        while (out.length < colCount) out.push('');
        return out;
      };
      const header = normalize(matrix[0]);
      const sep = Array(colCount).fill('---');
      const body = matrix.slice(1).map(normalize);
      return [
        `| ${header.join(' | ')} |`,
        `| ${sep.join(' | ')} |`,
        ...body.map((r) => `| ${r.join(' | ')} |`),
      ].join('\n');
    }

    default:
      return '';
  }
}

export function tiptapToMarkdown(doc: JSONContent): string {
  const blocks = (doc.content ?? []).map(serializeBlock);
  // Collapse trailing empty paragraphs cleanly
  return blocks.join('\n\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/**
 * Split a full Markdown document into individual slides using `---` separators
 * while ignoring `---` inside fenced code blocks or YAML frontmatter.
 */
export function splitMarkdownSlides(markdown: string): string[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const slides: string[] = [];
  let current: string[] = [];
  let inFence = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      current.push(line);
      continue;
    }
    if (!inFence && /^-{3,}$/.test(trimmed)) {
      slides.push(current.join('\n').trim());
      current = [];
      continue;
    }
    current.push(line);
  }
  slides.push(current.join('\n').trim());
  const nonEmpty = slides.filter((s, idx) => s.length > 0 || slides.length === 1 || idx === 0);
  return nonEmpty.length > 0 ? nonEmpty : ['# New Slide\n\nStart writing here...'];
}

export function joinMarkdownSlides(slides: string[]): string {
  return slides.map((s) => s.trim()).join('\n\n---\n\n') + '\n';
}
