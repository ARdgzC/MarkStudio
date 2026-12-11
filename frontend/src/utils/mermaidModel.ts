export type DiagramKind = 'flowchart' | 'pie' | 'sequence' | 'custom';

export type NodeShape = 'rect' | 'rounded' | 'diamond' | 'stadium' | 'circle' | 'cylinder';
export type EdgeStyle = '-->' | '-.->' | '==>' | '<-->';

export interface FlowSubgraph {
  id: string;
  title: string;
}

export interface FlowNode {
  id: string;
  label: string;
  shape: NodeShape;
  group?: string;
}

export interface FlowEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  style: EdgeStyle;
}

export interface FlowchartModel {
  kind: 'flowchart';
  direction: 'TD' | 'LR';
  subgraphs: FlowSubgraph[];
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export interface PieSlice {
  id: string;
  label: string;
  value: number;
}

export interface PieModel {
  kind: 'pie';
  title: string;
  slices: PieSlice[];
}

export interface SequenceParticipant {
  id: string;
  alias: string;
  label: string;
}

export type SequenceItem =
  | {
      type: 'message';
      id: string;
      from: string;
      to: string;
      arrow: '->>' | '-->>';
      message: string;
    }
  | {
      type: 'note';
      id: string;
      target: string;
      text: string;
    }
  | {
      type: 'block';
      id: string;
      keyword: 'alt' | 'else' | 'opt' | 'loop' | 'end';
      label: string;
    };

export interface SequenceModel {
  kind: 'sequence';
  autonumber: boolean;
  participants: SequenceParticipant[];
  items: SequenceItem[];
}

export interface CustomMermaidModel {
  kind: 'custom';
  raw: string;
}

export type MermaidModel = FlowchartModel | PieModel | SequenceModel | CustomMermaidModel;

/**
 * Mermaid v11 treats raw semicolons (`;`) inside sequenceDiagram messages and notes
 * as statement terminators, causing parse errors. Escape them as `#59;` for rendering.
 */
export function sanitizeMermaidForRender(code: string): string {
  const lines = code.replace(/\r\n/g, '\n').split('\n');
  const firstNonEmpty = lines.find((l) => l.trim() && !l.trim().startsWith('%%'))?.trim() ?? '';
  if (!/^sequenceDiagram\b/i.test(firstNonEmpty)) {
    return code;
  }
  return lines
    .map((line) => {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) return line;
      const head = line.slice(0, colonIdx + 1);
      const body = line.slice(colonIdx + 1);
      // Avoid double-escaping existing HTML entities like #59; or &amp;
      const escapedBody = body.replace(/(?<!#\d+|&[a-zA-Z]+);/g, '#59;');
      return head + escapedBody;
    })
    .join('\n');
}

function wrapNode(node: FlowNode): string {
  const safeLabel = node.label.replace(/"/g, "'");
  switch (node.shape) {
    case 'cylinder':
      return `${node.id}[("${safeLabel}")]`;
    case 'rounded':
      return `${node.id}("${safeLabel}")`;
    case 'diamond':
      return `${node.id}{"${safeLabel}"}`;
    case 'stadium':
      return `${node.id}(["${safeLabel}"])`;
    case 'circle':
      return `${node.id}(("${safeLabel}"))`;
    case 'rect':
    default:
      return `${node.id}["${safeLabel}"]`;
  }
}

function parseNodeToken(token: string, group?: string): FlowNode | null {
  const trimmed = token.trim();
  if (!trimmed) return null;

  const patterns: Array<{ re: RegExp; shape: NodeShape }> = [
    { re: /^([A-Za-z0-9_]+)\[\("?([^")]+)"?\)\]$/, shape: 'cylinder' },
    { re: /^([A-Za-z0-9_]+)\(\["?([^"\]]+)"?\]\)$/, shape: 'stadium' },
    { re: /^([A-Za-z0-9_]+)\(\("?([^")]+)"?\)\)$/, shape: 'circle' },
    { re: /^([A-Za-z0-9_]+)\["?([^"\]]+)"?\]$/, shape: 'rect' },
    { re: /^([A-Za-z0-9_]+)\{"?([^"}]+)"?\}$/, shape: 'diamond' },
    { re: /^([A-Za-z0-9_]+)\("?([^")]+)"?\)$/, shape: 'rounded' },
  ];

  for (const { re, shape } of patterns) {
    const m = re.exec(trimmed);
    if (m) {
      return { id: m[1], label: m[2].trim(), shape, group };
    }
  }

  const plain = /^([A-Za-z0-9_]+)$/.exec(trimmed);
  if (plain) {
    return { id: plain[1], label: plain[1], shape: 'rect', group };
  }
  return null;
}

function stripEdgeQuotes(raw: string): string {
  const t = raw.trim();
  if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) {
    return t.slice(1, -1);
  }
  return t;
}

export function parseMermaid(code: string): MermaidModel {
  const lines = code
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('%%'));

  if (lines.length === 0) {
    return {
      kind: 'flowchart',
      direction: 'LR',
      subgraphs: [],
      nodes: [
        { id: 'A', label: 'Start', shape: 'stadium' },
        { id: 'B', label: 'Process', shape: 'rect' },
      ],
      edges: [{ id: 'e1', from: 'A', to: 'B', label: '', style: '-->' }],
    };
  }

  const first = lines[0];

  // Flowchart / Graph (with subgraph, cylinder, and <--> support)
  const flowHeader = /^(?:flowchart|graph)\s+(TD|TB|LR|RL|BT)/i.exec(first);
  if (flowHeader) {
    const dirRaw = flowHeader[1].toUpperCase();
    const direction: 'TD' | 'LR' = dirRaw === 'LR' || dirRaw === 'RL' ? 'LR' : 'TD';
    const subgraphs: FlowSubgraph[] = [];
    const nodeMap = new Map<string, FlowNode>();
    const edges: FlowEdge[] = [];
    let currentGroup: string | undefined;

    const registerNode = (n: FlowNode | null) => {
      if (!n) return;
      const existing = nodeMap.get(n.id);
      if (!existing) {
        nodeMap.set(n.id, n);
      } else {
        // Keep richer label/shape and preserve group assignment
        const hasBetterLabel = existing.label === existing.id && n.label !== n.id;
        nodeMap.set(n.id, {
          id: n.id,
          label: hasBetterLabel ? n.label : existing.label,
          shape: hasBetterLabel ? n.shape : existing.shape,
          group: existing.group ?? n.group,
        });
      }
    };

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];

      const subMatch = /^subgraph\s+([A-Za-z0-9_]+)(?:\["?([^"\]]+)"?\])?$/.exec(line);
      if (subMatch) {
        const sgId = subMatch[1];
        const sgTitle = (subMatch[2] ?? sgId).trim();
        if (!subgraphs.some((s) => s.id === sgId)) {
          subgraphs.push({ id: sgId, title: sgTitle });
        }
        currentGroup = sgId;
        continue;
      }

      if (/^end$/i.test(line)) {
        currentGroup = undefined;
        continue;
      }

      const edgeRe = /^(.+?)\s*(<-->|-->|-.->|==>)\s*(?:\|([^|]*)\|\s*)?(.+)$/;
      const em = edgeRe.exec(line);
      if (em) {
        const left = parseNodeToken(em[1], currentGroup);
        const right = parseNodeToken(em[4], currentGroup);
        if (left && right) {
          registerNode(left);
          registerNode(right);
          edges.push({
            id: `e-${i}`,
            from: left.id,
            to: right.id,
            style: em[2] as EdgeStyle,
            label: stripEdgeQuotes(em[3] ?? ''),
          });
          continue;
        }
      }

      const solo = parseNodeToken(line, currentGroup);
      if (solo) {
        registerNode(solo);
      }
    }

    if (nodeMap.size > 0) {
      return {
        kind: 'flowchart',
        direction,
        subgraphs,
        nodes: Array.from(nodeMap.values()),
        edges,
      };
    }
  }

  // Pie Chart
  if (/^pie\b/i.test(first)) {
    let title = '';
    const titleInline = /^pie\s+(?:showData\s+)?title\s+(.+)$/i.exec(first);
    if (titleInline) title = titleInline[1].trim();
    const slices: PieSlice[] = [];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      const titleLine = /^title\s+(.+)$/i.exec(line);
      if (titleLine) {
        title = titleLine[1].trim();
        continue;
      }
      const sliceRe = /^"([^"]+)"\s*:\s*([0-9.]+)$/;
      const sm = sliceRe.exec(line);
      if (sm) {
        slices.push({ id: `s-${i}`, label: sm[1], value: Number(sm[2]) || 0 });
      }
    }
    return {
      kind: 'pie',
      title: title || 'Distribution',
      slices: slices.length > 0 ? slices : [{ id: 's-1', label: 'Category A', value: 50 }],
    };
  }

  // Sequence Diagram (with autonumber, participants, notes, alt/else/end)
  if (/^sequenceDiagram$/i.test(first)) {
    let autonumber = false;
    const participants: SequenceParticipant[] = [];
    const items: SequenceItem[] = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];

      if (/^autonumber$/i.test(line)) {
        autonumber = true;
        continue;
      }

      const partMatch = /^(?:participant|actor)\s+([^\s]+)(?:\s+as\s+(.+))?$/i.exec(line);
      if (partMatch) {
        participants.push({
          id: `p-${i}`,
          alias: partMatch[1].trim(),
          label: (partMatch[2] ?? partMatch[1]).trim(),
        });
        continue;
      }

      const noteMatch = /^Note\s+over\s+([^:]+):\s*(.*)$/i.exec(line);
      if (noteMatch) {
        items.push({
          type: 'note',
          id: `note-${i}`,
          target: noteMatch[1].trim(),
          text: noteMatch[2].trim().replace(/#59;/g, ';'),
        });
        continue;
      }

      const blockMatch = /^(alt|else|opt|loop)\s*(.*)$/i.exec(line);
      if (blockMatch) {
        items.push({
          type: 'block',
          id: `blk-${i}`,
          keyword: blockMatch[1].toLowerCase() as 'alt' | 'else' | 'opt' | 'loop',
          label: blockMatch[2].trim(),
        });
        continue;
      }

      if (/^end$/i.test(line)) {
        items.push({
          type: 'block',
          id: `end-${i}`,
          keyword: 'end',
          label: '',
        });
        continue;
      }

      const msgMatch = /^([^->\s]+)\s*(-->>|->>)\s*([^:\s]+)\s*:\s*(.*)$/.exec(line);
      if (msgMatch) {
        items.push({
          type: 'message',
          id: `seq-${i}`,
          from: msgMatch[1].trim(),
          arrow: msgMatch[2] as '->>' | '-->>',
          to: msgMatch[3].trim(),
          message: msgMatch[4].trim().replace(/#59;/g, ';'),
        });
      }
    }

    return {
      kind: 'sequence',
      autonumber,
      participants,
      items:
        items.length > 0
          ? items
          : [{ type: 'message', id: 'seq-1', from: 'User', to: 'App', arrow: '->>', message: 'Opens document' }],
    };
  }

  return { kind: 'custom', raw: code };
}

export function serializeMermaid(model: MermaidModel): string {
  switch (model.kind) {
    case 'flowchart': {
      const lines: string[] = [`flowchart ${model.direction}`];
      const grouped = new Map<string, FlowNode[]>();
      const ungrouped: FlowNode[] = [];

      for (const node of model.nodes) {
        if (node.group && model.subgraphs.some((s) => s.id === node.group)) {
          const list = grouped.get(node.group) ?? [];
          list.push(node);
          grouped.set(node.group, list);
        } else {
          ungrouped.push(node);
        }
      }

      for (const sg of model.subgraphs) {
        const sgNodes = grouped.get(sg.id) ?? [];
        lines.push(`    subgraph ${sg.id}["${sg.title.replace(/"/g, "'")}"]`);
        for (const n of sgNodes) {
          lines.push(`        ${wrapNode(n)}`);
        }
        // Edges completely inside this subgraph
        const sgIds = new Set(sgNodes.map((n) => n.id));
        for (const edge of model.edges) {
          if (sgIds.has(edge.from) && sgIds.has(edge.to)) {
            const lbl = edge.label.trim() ? `|"${edge.label.trim().replace(/"/g, "'")}"| ` : '';
            lines.push(`        ${edge.from} ${edge.style} ${lbl}${edge.to}`);
          }
        }
        lines.push('    end');
      }

      for (const n of ungrouped) {
        lines.push(`    ${wrapNode(n)}`);
      }

      // Cross-group or ungrouped edges
      const nodeGroup = new Map<string, string | undefined>(model.nodes.map((n) => [n.id, n.group]));
      for (const edge of model.edges) {
        if (!edge.from || !edge.to) continue;
        const gFrom = nodeGroup.get(edge.from);
        const gTo = nodeGroup.get(edge.to);
        if (gFrom && gFrom === gTo && model.subgraphs.some((s) => s.id === gFrom)) {
          continue; // already emitted inside subgraph
        }
        const lbl = edge.label.trim() ? `|"${edge.label.trim().replace(/"/g, "'")}"| ` : '';
        lines.push(`    ${edge.from} ${edge.style} ${lbl}${edge.to}`);
      }

      return lines.join('\n');
    }

    case 'pie': {
      const lines: string[] = [`pie showData`, `    title ${model.title || 'Chart'}`];
      for (const s of model.slices) {
        lines.push(`    "${s.label.replace(/"/g, "'")}" : ${s.value}`);
      }
      return lines.join('\n');
    }

    case 'sequence': {
      const lines: string[] = ['sequenceDiagram'];
      if (model.autonumber) {
        lines.push('    autonumber');
      }
      for (const p of model.participants) {
        if (p.label && p.label !== p.alias) {
          lines.push(`    participant ${p.alias} as ${p.label}`);
        } else {
          lines.push(`    participant ${p.alias}`);
        }
      }
      let indent = 1;
      for (const item of model.items) {
        if (item.type === 'block') {
          if (item.keyword === 'else') {
            lines.push(`${'    '.repeat(Math.max(1, indent - 1))}else ${item.label}`.trimEnd());
          } else if (item.keyword === 'end') {
            indent = Math.max(1, indent - 1);
            lines.push(`${'    '.repeat(indent)}end`);
          } else {
            lines.push(`${'    '.repeat(indent)}${item.keyword} ${item.label}`.trimEnd());
            indent++;
          }
        } else if (item.type === 'note') {
          const safeText = item.text.replace(/;/g, '#59;');
          lines.push(`${'    '.repeat(indent)}Note over ${item.target}: ${safeText}`);
        } else {
          const safeMsg = item.message.replace(/;/g, '#59;');
          lines.push(`${'    '.repeat(indent)}${item.from}${item.arrow}${item.to}: ${safeMsg}`);
        }
      }
      return lines.join('\n');
    }

    case 'custom':
    default:
      return model.raw;
  }
}

export const MERMAID_TEMPLATES: Record<string, { label: string; code: string }> = {
  flowchart: {
    label: 'Flowchart',
    code: `flowchart LR
    A(["Start"])
    B["Write Visually"]
    C{"Need Diagram?"}
    D["Edit Nodes and Arrows"]
    E(["Save Clean Markdown"])
    A --> B
    B --> C
    C -->|"Yes"| D
    C -->|"No"| E
    D --> E`,
  },
  pie: {
    label: 'Pie Chart',
    code: `pie showData
    title Project Time Breakdown
    "Design" : 30
    "Engineering" : 45
    "Testing" : 15
    "Docs" : 10`,
  },
  sequence: {
    label: 'Sequence Diagram',
    code: `sequenceDiagram
    autonumber
    participant User as Author
    participant App as MarkStudio
    participant Disk as Markdown File
    User->>App: Edit Diagram Visually
    App->>Disk: Generate Clean Mermaid Code
    Disk-->>User: Saved .md File`,
  },
};
