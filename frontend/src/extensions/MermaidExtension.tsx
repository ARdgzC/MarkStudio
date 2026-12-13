import React, { useEffect, useId, useMemo, useState } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import mermaid from 'mermaid';
import elkLayouts from '@mermaid-js/layout-elk';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  GitBranch,
  Image as ImageIcon,
  Maximize2,
  MessageSquare,
  PieChart,
  Plus,
  RotateCcw,
  Trash2,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  copyDiagramPng,
  downloadDiagramPng,
  downloadDiagramSvg,
} from '../utils/exportDiagram';
import {
  MERMAID_TEMPLATES,
  parseMermaid,
  sanitizeMermaidForRender,
  serializeMermaid,
  type EdgeStyle,
  type FlowchartModel,
  type MermaidModel,
  type NodeShape,
  type PieModel,
  type SequenceItem,
  type SequenceModel,
} from '../utils/mermaidModel';

export type DiagramTheme = 'light' | 'dark' | 'classic';
export type DiagramLayout = 'elk' | 'dagre';

const diagramViewPrefs = new Map<string, { theme: DiagramTheme; layout: DiagramLayout }>();

export function getDiagramViewPref(code: string): { theme: DiagramTheme; layout: DiagramLayout } {
  return diagramViewPrefs.get(code.trim()) ?? { theme: 'dark', layout: 'elk' };
}

let elkRegistered = false;
function ensureElkRegistered() {
  if (!elkRegistered) {
    mermaid.registerLayoutLoaders(elkLayouts);
    elkRegistered = true;
  }
}

// Serialize mermaid renders so per-diagram theme/layout config never races
let renderQueue: Promise<void> = Promise.resolve();

export function renderMermaidQueued(
  id: string,
  code: string,
  diagramTheme: DiagramTheme,
  diagramLayout: DiagramLayout,
  htmlLabels = true,
): Promise<string> {
  return new Promise((resolve, reject) => {
    renderQueue = renderQueue.then(async () => {
      try {
        ensureElkRegistered();

        const themeConfig =
          diagramTheme === 'dark'
            ? {
                theme: 'base' as const,
                themeVariables: {
                  darkMode: true,
                  background: '#181a1f',
                  primaryColor: '#23262e',
                  primaryTextColor: '#f1f5f9',
                  primaryBorderColor: '#4b5563',
                  lineColor: '#9ca3af',
                  secondaryColor: '#1f232b',
                  tertiaryColor: '#1e2026',
                  clusterBkg: '#1c1f26',
                  clusterBorder: '#374151',
                  edgeLabelBackground: '#181a1f',
                  actorBkg: '#23262e',
                  actorBorder: '#4b5563',
                  actorTextColor: '#f1f5f9',
                  noteBkgColor: '#2c2a1e',
                  noteBorderColor: '#78716c',
                  noteTextColor: '#fef3c7',
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '13px',
                },
              }
            : diagramTheme === 'light'
              ? {
                  theme: 'base' as const,
                  themeVariables: {
                    darkMode: false,
                    background: '#ffffff',
                    primaryColor: '#f8fafc',
                    primaryTextColor: '#0f172a',
                    primaryBorderColor: '#6366f1',
                    lineColor: '#64748b',
                    secondaryColor: '#eef2ff',
                    tertiaryColor: '#f1f5f9',
                    clusterBkg: '#f8fafc',
                    clusterBorder: '#cbd5e1',
                    edgeLabelBackground: '#ffffff',
                    actorBkg: '#eef2ff',
                    actorBorder: '#6366f1',
                    actorTextColor: '#0f172a',
                    noteBkgColor: '#fefce8',
                    noteBorderColor: '#eab308',
                    noteTextColor: '#422006',
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '13px',
                  },
                }
              : {
                  theme: 'default' as const,
                  themeVariables: {
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '13px',
                  },
                };

        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'loose',
          layout: diagramLayout,
          elk: {
            mergeEdges: true,
            nodePlacementStrategy: 'SIMPLE',
          },
          flowchart: {
            useMaxWidth: htmlLabels,
            htmlLabels,
            padding: 14,
            nodeSpacing: 40,
            rankSpacing: 50,
          },
          sequence: {
            useMaxWidth: htmlLabels,
            wrap: true,
          },
          ...themeConfig,
        });

        const sanitized = sanitizeMermaidForRender(code || 'flowchart LR\n  A[Start] --> B[End]');
        const { svg } = await mermaid.render(id, sanitized);
        resolve(svg);
      } catch (err) {
        reject(err);
      }
    });
  });
}

const SHAPE_OPTIONS: Array<{ value: NodeShape; label: string }> = [
  { value: 'rect', label: 'Box' },
  { value: 'rounded', label: 'Rounded' },
  { value: 'stadium', label: 'Pill' },
  { value: 'diamond', label: 'Decision' },
  { value: 'circle', label: 'Circle' },
  { value: 'cylinder', label: 'Database' },
];

const EDGE_OPTIONS: Array<{ value: EdgeStyle; label: string }> = [
  { value: '-->', label: 'Solid Arrow' },
  { value: '-.->', label: 'Dashed Arrow' },
  { value: '==>', label: 'Thick Arrow' },
  { value: '<-->', label: 'Two-Way Arrow' },
];

function MermaidNodeView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const code = String(node.attrs.code ?? '');
  const uniqueId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [svg, setSvg] = useState<string>('');
  const [renderError, setRenderError] = useState<string>('');
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [tab, setTab] = useState<'visual' | 'code'>('visual');
  const [zoom, setZoom] = useState<number>(100);
  const [fullscreen, setFullscreen] = useState<boolean>(false);
  const diagramTheme = (node.attrs.diagramTheme as DiagramTheme) || 'dark';
  const diagramLayout = (node.attrs.diagramLayout as DiagramLayout) || 'elk';
  const [exportMenuOpen, setExportMenuOpen] = useState<boolean>(false);
  const [exportStatus, setExportStatus] = useState<'idle' | 'busy' | 'copied'>('idle');

  const setDiagramTheme = (nextTheme: DiagramTheme) => {
    diagramViewPrefs.set(code.trim(), { theme: nextTheme, layout: diagramLayout });
    updateAttributes({ diagramTheme: nextTheme });
  };

  const setDiagramLayout = (nextLayout: DiagramLayout) => {
    diagramViewPrefs.set(code.trim(), { theme: diagramTheme, layout: nextLayout });
    updateAttributes({ diagramLayout: nextLayout });
  };

  useEffect(() => {
    if (code.trim()) {
      diagramViewPrefs.set(code.trim(), { theme: diagramTheme, layout: diagramLayout });
    }
  }, [code, diagramTheme, diagramLayout]);

  const model = useMemo<MermaidModel>(() => parseMermaid(code), [code]);

  const handleExport = async (format: 'png' | 'svg' | 'copy') => {
    setExportMenuOpen(false);
    setExportStatus('busy');
    try {
      // Re-render with htmlLabels=false so all text is native SVG <text> (guaranteed complete in PNG and SVG)
      const exportSvg = await renderMermaidQueued(
        `mmd_export_${uniqueId}_${Date.now()}`,
        code,
        diagramTheme,
        diagramLayout,
        false,
      );
      const bgColor = diagramTheme === 'dark' ? '#181a1f' : '#ffffff';
      const baseName = `diagram-${model.kind}-${new Date().toISOString().slice(0, 10)}`;

      if (format === 'png') {
        await downloadDiagramPng(exportSvg, baseName, bgColor, 3);
        setExportStatus('idle');
      } else if (format === 'svg') {
        downloadDiagramSvg(exportSvg, baseName, bgColor);
        setExportStatus('idle');
      } else {
        await copyDiagramPng(exportSvg, bgColor, 3);
        setExportStatus('copied');
        setTimeout(() => setExportStatus('idle'), 1800);
      }
    } catch (err) {
      console.error('Diagram export failed:', err);
      setExportStatus('idle');
    }
  };

  useEffect(() => {
    let active = true;
    renderMermaidQueued(`mmd_${uniqueId}_${Date.now()}`, code, diagramTheme, diagramLayout)
      .then((out) => {
        if (active) {
          setSvg(out);
          setRenderError('');
        }
      })
      .catch((err) => {
        if (active) {
          setRenderError(err instanceof Error ? err.message : 'Invalid Mermaid syntax');
        }
      });
    return () => {
      active = false;
    };
  }, [code, uniqueId, diagramTheme, diagramLayout]);

  const commitModel = (next: MermaidModel) => {
    updateAttributes({ code: serializeMermaid(next) });
  };

  // Flowchart helpers
  const updateFlow = (fn: (m: FlowchartModel) => FlowchartModel) => {
    if (model.kind !== 'flowchart') return;
    commitModel(fn(model));
  };

  const addFlowNode = () => {
    if (model.kind !== 'flowchart') return;
    const existingIds = new Set(model.nodes.map((n) => n.id));
    let idx = model.nodes.length + 1;
    let id = `N${idx}`;
    while (existingIds.has(id)) {
      idx++;
      id = `N${idx}`;
    }
    const prev = model.nodes[model.nodes.length - 1];
    const nextNodes = [
      ...model.nodes,
      { id, label: `Step ${idx}`, shape: 'rect' as NodeShape, group: prev?.group },
    ];
    const nextEdges = prev
      ? [...model.edges, { id: `e-${Date.now()}`, from: prev.id, to: id, label: '', style: '-->' as EdgeStyle }]
      : model.edges;
    commitModel({ ...model, nodes: nextNodes, edges: nextEdges });
  };

  const addSubgraph = () => {
    if (model.kind !== 'flowchart') return;
    const idx = model.subgraphs.length + 1;
    const id = `Group${idx}`;
    updateFlow((m) => ({
      ...m,
      subgraphs: [...m.subgraphs, { id, title: `Section ${idx}` }],
    }));
  };

  // Pie helpers
  const updatePie = (fn: (m: PieModel) => PieModel) => {
    if (model.kind !== 'pie') return;
    commitModel(fn(model));
  };

  // Sequence helpers
  const updateSeq = (fn: (m: SequenceModel) => SequenceModel) => {
    if (model.kind !== 'sequence') return;
    commitModel(fn(model));
  };

  const canvasBg = diagramTheme === 'dark' ? 'bg-[#181a1f]' : 'bg-white';

  return (
    <NodeViewWrapper
      className={`my-4 rounded-xl border transition-all bg-white text-slate-900 shadow-sm print-avoid-break print:border-slate-200 print:shadow-none ${
        selected || isEditing ? 'border-indigo-400 ring-2 ring-indigo-100 print:ring-0' : 'border-slate-200 hover:border-slate-300'
      }`}
      contentEditable={false}
    >
      {/* Card Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-100 bg-slate-50/90 rounded-t-xl">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          {model.kind === 'pie' ? (
            <PieChart className="w-3.5 h-3.5 text-indigo-600" />
          ) : (
            <GitBranch className="w-3.5 h-3.5 text-indigo-600" />
          )}
          <span>Visual Diagram</span>
          <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 capitalize text-[11px]">
            {model.kind}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Layout Engine Picker (for flowcharts) */}
          {model.kind === 'flowchart' && (
            <select
              value={diagramLayout}
              onChange={(e) => setDiagramLayout(e.target.value as DiagramLayout)}
              title="Diagram Layout Engine"
              className="text-[11px] font-medium px-2 py-1 rounded-md border border-slate-200 bg-white text-slate-700 cursor-pointer"
            >
              <option value="elk">Orthogonal (ELK)</option>
              <option value="dagre">Classic (Dagre)</option>
            </select>
          )}

          {/* Theme Picker */}
          <select
            value={diagramTheme}
            onChange={(e) => setDiagramTheme(e.target.value as DiagramTheme)}
            title="Diagram Theme"
            className="text-[11px] font-medium px-2 py-1 rounded-md border border-slate-200 bg-white text-slate-700 cursor-pointer"
          >
            <option value="dark">Dark Studio</option>
            <option value="light">Modern Light</option>
            <option value="classic">Classic</option>
          </select>

          {/* Zoom Controls */}
          <div className="inline-flex items-center rounded-md border border-slate-200 bg-white px-1 py-0.5 text-[11px] text-slate-600">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(50, z - 25))}
              className="p-0.5 rounded hover:bg-slate-100 cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 font-mono min-w-[40px] text-center">{zoom}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(250, z + 25))}
              className="p-0.5 rounded hover:bg-slate-100 cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            {zoom !== 100 && (
              <button
                type="button"
                onClick={() => setZoom(100)}
                className="p-0.5 rounded hover:bg-slate-100 cursor-pointer"
                title="Fit to Width"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              className="p-0.5 ml-0.5 border-l border-slate-200 pl-1 rounded-r hover:bg-slate-100 cursor-pointer"
              title="Expand Fullscreen"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Export Image Dropdown */}
          <div className="relative">
            <button
              type="button"
              disabled={exportStatus === 'busy' || Boolean(renderError)}
              onClick={() => setExportMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:border-indigo-400 hover:text-indigo-700 disabled:opacity-40 cursor-pointer"
              title="Export complete diagram as PNG or SVG"
            >
              {exportStatus === 'copied' ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Download className="w-3.5 h-3.5 text-indigo-600" />
              )}
              <span>{exportStatus === 'busy' ? 'Exporting...' : exportStatus === 'copied' ? 'Copied' : 'Export'}</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {exportMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-52 rounded-xl bg-white border border-slate-200 shadow-lg py-1.5 z-30">
                <button
                  type="button"
                  onClick={() => handleExport('png')}
                  className="w-full flex items-center gap-2 text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-indigo-600" />
                  Download PNG (High-Res 3x)
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('svg')}
                  className="w-full flex items-center gap-2 text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  Download SVG (Vector)
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('copy')}
                  className="w-full flex items-center gap-2 text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-violet-600" />
                  Copy PNG to Clipboard
                </button>
              </div>
            )}
          </div>

          {!isEditing && (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" />
              Edit Visually
            </button>
          )}
          {isEditing && (
            <>
              <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setTab('visual')}
                  className={`px-2 py-0.5 rounded cursor-pointer ${
                    tab === 'visual' ? 'bg-indigo-600 text-white font-medium' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Visual
                </button>
                <button
                  type="button"
                  onClick={() => setTab('code')}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer ${
                    tab === 'code' ? 'bg-indigo-600 text-white font-medium' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Code2 className="w-3 h-3" />
                  Mermaid
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="p-1 rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 cursor-pointer"
                title="Close editor"
              >
                <X className="w-4 h-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={deleteNode}
            className="p-1 rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
            title="Delete diagram"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Diagram Canvas (Clean Fit-to-Width + Scrollable Zoom) */}
      <div
        className={`p-5 overflow-auto max-h-[680px] min-h-[160px] cursor-pointer transition-colors print:max-h-none print:overflow-visible print:rounded-xl ${canvasBg} ${
          isEditing ? '' : 'rounded-b-xl'
        }`}
        onDoubleClick={() => setIsEditing(true)}
      >
        {renderError ? (
          <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 max-w-full">
            <strong>Diagram syntax issue:</strong> {renderError}
          </div>
        ) : (
          <div
            style={{ width: `${zoom}%`, minWidth: zoom > 100 ? `${zoom}%` : undefined }}
            className="mermaid-svg-host mx-auto"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        )}
      </div>

      {/* Interactive Visual Studio Drawer */}
      {isEditing && (
        <div className="no-print border-t border-slate-200 bg-slate-50/70 p-4 rounded-b-xl space-y-4">
          {/* Template Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="font-medium text-slate-700">Switch Template:</span>
              {Object.entries(MERMAID_TEMPLATES).map(([key, tpl]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    updateAttributes({ code: tpl.code });
                    setTab('visual');
                  }}
                  className="px-2 py-1 rounded border border-slate-200 bg-white hover:border-indigo-400 hover:text-indigo-700 text-slate-700 transition-colors cursor-pointer"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          {tab === 'code' || model.kind === 'custom' ? (
            <div className="space-y-2">
              {model.kind === 'custom' && tab === 'visual' && (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
                  This diagram uses advanced Mermaid syntax. You can edit it directly below or pick a visual template above.
                </p>
              )}
              <textarea
                value={code}
                onChange={(e) => updateAttributes({ code: e.target.value })}
                rows={10}
                spellCheck={false}
                className="w-full font-mono text-xs p-3 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
            </div>
          ) : model.kind === 'flowchart' ? (
            <div className="space-y-4">
              {/* Direction + Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-700">Layout Direction:</span>
                  <button
                    type="button"
                    onClick={() => updateFlow((m) => ({ ...m, direction: 'LR' }))}
                    className={`px-2.5 py-1 rounded-md border cursor-pointer ${
                      model.direction === 'LR'
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    Left to Right
                  </button>
                  <button
                    type="button"
                    onClick={() => updateFlow((m) => ({ ...m, direction: 'TD' }))}
                    className={`px-2.5 py-1 rounded-md border cursor-pointer ${
                      model.direction === 'TD'
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    Top to Bottom
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={addSubgraph}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:border-indigo-400 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Group
                  </button>
                  <button
                    type="button"
                    onClick={addFlowNode}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Node
                  </button>
                </div>
              </div>

              {/* Subgraph Groups */}
              {model.subgraphs.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                    Groups (Subgraphs)
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {model.subgraphs.map((sg) => (
                      <div key={sg.id} className="flex items-center gap-2 bg-white p-2 rounded-lg border border-slate-200">
                        <span className="text-[11px] font-mono font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                          {sg.id}
                        </span>
                        <input
                          type="text"
                          value={sg.title}
                          onChange={(e) =>
                            updateFlow((m) => ({
                              ...m,
                              subgraphs: m.subgraphs.map((item) =>
                                item.id === sg.id ? { ...item, title: e.target.value } : item,
                              ),
                            }))
                          }
                          className="flex-1 min-w-0 text-xs px-2 py-1 rounded border border-slate-200"
                          placeholder="Group title"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateFlow((m) => ({
                              ...m,
                              subgraphs: m.subgraphs.filter((item) => item.id !== sg.id),
                              nodes: m.nodes.map((n) => (n.group === sg.id ? { ...n, group: undefined } : n)),
                            }))
                          }
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Remove group"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Nodes Grid */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                  Shapes and Labels ({model.nodes.length})
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
                  {model.nodes.map((n) => (
                    <div
                      key={n.id}
                      className="flex flex-wrap items-center gap-1.5 bg-white p-2 rounded-lg border border-slate-200"
                    >
                      <span className="text-[11px] font-mono font-semibold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                        {n.id}
                      </span>
                      <input
                        type="text"
                        value={n.label}
                        onChange={(e) =>
                          updateFlow((m) => ({
                            ...m,
                            nodes: m.nodes.map((item) =>
                              item.id === n.id ? { ...item, label: e.target.value } : item,
                            ),
                          }))
                        }
                        className="flex-1 min-w-[120px] text-xs px-2 py-1 rounded border border-slate-200 focus:outline-none focus:border-indigo-400"
                        placeholder="Node text"
                      />
                      <select
                        value={n.shape}
                        onChange={(e) =>
                          updateFlow((m) => ({
                            ...m,
                            nodes: m.nodes.map((item) =>
                              item.id === n.id ? { ...item, shape: e.target.value as NodeShape } : item,
                            ),
                          }))
                        }
                        className="text-xs px-1.5 py-1 rounded border border-slate-200 bg-slate-50"
                      >
                        {SHAPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      {model.subgraphs.length > 0 && (
                        <select
                          value={n.group ?? ''}
                          onChange={(e) =>
                            updateFlow((m) => ({
                              ...m,
                              nodes: m.nodes.map((item) =>
                                item.id === n.id
                                  ? { ...item, group: e.target.value || undefined }
                                  : item,
                              ),
                            }))
                          }
                          className="text-xs px-1.5 py-1 rounded border border-slate-200 bg-amber-50/60 max-w-[110px]"
                          title="Assign to group"
                        >
                          <option value="">No Group</option>
                          {model.subgraphs.map((sg) => (
                            <option key={sg.id} value={sg.id}>
                              {sg.id}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          updateFlow((m) => ({
                            ...m,
                            nodes: m.nodes.filter((item) => item.id !== n.id),
                            edges: m.edges.filter((ed) => ed.from !== n.id && ed.to !== n.id),
                          }))
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Remove node"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Connections */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                    Connections ({model.edges.length})
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (model.nodes.length < 2) return;
                      updateFlow((m) => ({
                        ...m,
                        edges: [
                          ...m.edges,
                          {
                            id: `e-${Date.now()}`,
                            from: m.nodes[0].id,
                            to: m.nodes[m.nodes.length - 1].id,
                            label: '',
                            style: '-->',
                          },
                        ],
                      }));
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium bg-white border border-slate-200 hover:border-indigo-400 text-slate-700 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Add Arrow
                  </button>
                </div>

                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                  {model.edges.map((edge) => (
                    <div
                      key={edge.id}
                      className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-lg border border-slate-200 text-xs"
                    >
                      <select
                        value={edge.from}
                        onChange={(e) =>
                          updateFlow((m) => ({
                            ...m,
                            edges: m.edges.map((ed) =>
                              ed.id === edge.id ? { ...ed, from: e.target.value } : ed,
                            ),
                          }))
                        }
                        className="px-2 py-1 rounded border border-slate-200 bg-slate-50 max-w-[160px]"
                      >
                        {model.nodes.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.id}: {n.label}
                          </option>
                        ))}
                      </select>

                      <select
                        value={edge.style}
                        onChange={(e) =>
                          updateFlow((m) => ({
                            ...m,
                            edges: m.edges.map((ed) =>
                              ed.id === edge.id ? { ...ed, style: e.target.value as EdgeStyle } : ed,
                            ),
                          }))
                        }
                        className="px-2 py-1 rounded border border-slate-200 bg-slate-50"
                      >
                        {EDGE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />

                      <select
                        value={edge.to}
                        onChange={(e) =>
                          updateFlow((m) => ({
                            ...m,
                            edges: m.edges.map((ed) =>
                              ed.id === edge.id ? { ...ed, to: e.target.value } : ed,
                            ),
                          }))
                        }
                        className="px-2 py-1 rounded border border-slate-200 bg-slate-50 max-w-[160px]"
                      >
                        {model.nodes.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.id}: {n.label}
                          </option>
                        ))}
                      </select>

                      <input
                        type="text"
                        value={edge.label}
                        onChange={(e) =>
                          updateFlow((m) => ({
                            ...m,
                            edges: m.edges.map((ed) =>
                              ed.id === edge.id ? { ...ed, label: e.target.value } : ed,
                            ),
                          }))
                        }
                        placeholder="Arrow label (optional)"
                        className="flex-1 min-w-[140px] px-2 py-1 rounded border border-slate-200 focus:outline-none focus:border-indigo-400"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          updateFlow((m) => ({
                            ...m,
                            edges: m.edges.filter((ed) => ed.id !== edge.id),
                          }))
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : model.kind === 'pie' ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-slate-700">Chart Title:</label>
                <input
                  type="text"
                  value={model.title}
                  onChange={(e) => updatePie((m) => ({ ...m, title: e.target.value }))}
                  className="flex-1 text-xs px-2.5 py-1.5 rounded-md border border-slate-200 bg-white focus:outline-none focus:border-indigo-400"
                />
                <button
                  type="button"
                  onClick={() =>
                    updatePie((m) => ({
                      ...m,
                      slices: [...m.slices, { id: `s-${Date.now()}`, label: 'New Slice', value: 20 }],
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Slice
                </button>
              </div>
              <div className="space-y-1.5">
                {model.slices.map((s) => (
                  <div key={s.id} className="flex items-center gap-2 bg-white p-2 rounded-lg border border-slate-200">
                    <input
                      type="text"
                      value={s.label}
                      onChange={(e) =>
                        updatePie((m) => ({
                          ...m,
                          slices: m.slices.map((item) =>
                            item.id === s.id ? { ...item, label: e.target.value } : item,
                          ),
                        }))
                      }
                      className="flex-1 text-xs px-2 py-1 rounded border border-slate-200"
                      placeholder="Slice label"
                    />
                    <input
                      type="number"
                      min={0}
                      value={s.value}
                      onChange={(e) =>
                        updatePie((m) => ({
                          ...m,
                          slices: m.slices.map((item) =>
                            item.id === s.id ? { ...item, value: Number(e.target.value) || 0 } : item,
                          ),
                        }))
                      }
                      className="w-24 text-xs px-2 py-1 rounded border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updatePie((m) => ({
                          ...m,
                          slices: m.slices.filter((item) => item.id !== s.id),
                        }))
                      }
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* Rich Sequence Diagram Visual Editor */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={model.autonumber}
                    onChange={(e) => updateSeq((m) => ({ ...m, autonumber: e.target.checked }))}
                    className="rounded accent-indigo-600"
                  />
                  Auto-number steps
                </label>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateSeq((m) => ({
                        ...m,
                        participants: [
                          ...m.participants,
                          {
                            id: `p-${Date.now()}`,
                            alias: `Actor${m.participants.length + 1}`,
                            label: `Actor ${m.participants.length + 1}`,
                          },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:border-indigo-400 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Add Actor
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateSeq((m) => ({
                        ...m,
                        items: [
                          ...m.items,
                          {
                            type: 'note',
                            id: `note-${Date.now()}`,
                            target: m.participants[0]?.alias || 'User',
                            text: 'Important note here',
                          },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:border-indigo-400 cursor-pointer"
                  >
                    <MessageSquare className="w-3 h-3" />
                    Add Note
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateSeq((m) => ({
                        ...m,
                        items: [
                          ...m.items,
                          {
                            type: 'message',
                            id: `seq-${Date.now()}`,
                            from: m.participants[0]?.alias || 'Client',
                            to: m.participants[1]?.alias || 'Server',
                            arrow: '->>',
                            message: 'Request',
                          },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Step
                  </button>
                </div>
              </div>

              {model.participants.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                    Actors and Participants ({model.participants.length})
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                    {model.participants.map((p) => (
                      <div key={p.id} className="flex items-center gap-1.5 bg-white p-2 rounded-lg border border-slate-200 text-xs">
                        <input
                          type="text"
                          value={p.alias}
                          onChange={(e) =>
                            updateSeq((m) => ({
                              ...m,
                              participants: m.participants.map((item) =>
                                item.id === p.id ? { ...item, alias: e.target.value } : item,
                              ),
                            }))
                          }
                          className="w-24 font-mono px-2 py-1 rounded border border-slate-200 bg-slate-50"
                          placeholder="ID"
                        />
                        <input
                          type="text"
                          value={p.label}
                          onChange={(e) =>
                            updateSeq((m) => ({
                              ...m,
                              participants: m.participants.map((item) =>
                                item.id === p.id ? { ...item, label: e.target.value } : item,
                              ),
                            }))
                          }
                          className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-200"
                          placeholder="Display Label"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateSeq((m) => ({
                              ...m,
                              participants: m.participants.filter((item) => item.id !== p.id),
                            }))
                          }
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                  Sequence Steps ({model.items.length})
                </div>
                <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                  {model.items.map((st: SequenceItem) => {
                    if (st.type === 'note') {
                      return (
                        <div
                          key={st.id}
                          className="flex flex-wrap items-center gap-2 bg-amber-50/70 p-2 rounded-lg border border-amber-200 text-xs"
                        >
                          <span className="px-1.5 py-0.5 rounded bg-amber-200/70 text-amber-900 font-semibold text-[11px]">
                            Note over
                          </span>
                          <input
                            type="text"
                            value={st.target}
                            onChange={(e) =>
                              updateSeq((m) => ({
                                ...m,
                                items: m.items.map((item) =>
                                  item.id === st.id && item.type === 'note'
                                    ? { ...item, target: e.target.value }
                                    : item,
                                ),
                              }))
                            }
                            className="w-32 px-2 py-1 rounded border border-amber-300 bg-white font-mono"
                            placeholder="Actor or A,B"
                          />
                          <input
                            type="text"
                            value={st.text}
                            onChange={(e) =>
                              updateSeq((m) => ({
                                ...m,
                                items: m.items.map((item) =>
                                  item.id === st.id && item.type === 'note'
                                    ? { ...item, text: e.target.value }
                                    : item,
                                ),
                              }))
                            }
                            className="flex-1 min-w-[160px] px-2 py-1 rounded border border-amber-300 bg-white"
                            placeholder="Note text"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateSeq((m) => ({ ...m, items: m.items.filter((item) => item.id !== st.id) }))
                            }
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    }

                    if (st.type === 'block') {
                      return (
                        <div
                          key={st.id}
                          className="flex items-center gap-2 bg-violet-50/70 p-2 rounded-lg border border-violet-200 text-xs"
                        >
                          <span className="px-1.5 py-0.5 rounded bg-violet-200/80 text-violet-900 font-mono font-semibold uppercase text-[11px]">
                            {st.keyword}
                          </span>
                          {st.keyword !== 'end' ? (
                            <input
                              type="text"
                              value={st.label}
                              onChange={(e) =>
                                updateSeq((m) => ({
                                  ...m,
                                  items: m.items.map((item) =>
                                    item.id === st.id && item.type === 'block'
                                      ? { ...item, label: e.target.value }
                                      : item,
                                  ),
                                }))
                              }
                              className="flex-1 px-2 py-1 rounded border border-violet-300 bg-white"
                              placeholder="Condition label"
                            />
                          ) : (
                            <span className="flex-1 text-violet-700 italic">End conditional block</span>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              updateSeq((m) => ({ ...m, items: m.items.filter((item) => item.id !== st.id) }))
                            }
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={st.id}
                        className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-lg border border-slate-200 text-xs"
                      >
                        <input
                          type="text"
                          value={st.from}
                          onChange={(e) =>
                            updateSeq((m) => ({
                              ...m,
                              items: m.items.map((item) =>
                                item.id === st.id && item.type === 'message'
                                  ? { ...item, from: e.target.value }
                                  : item,
                              ),
                            }))
                          }
                          className="w-24 px-2 py-1 rounded border border-slate-200 font-mono"
                          placeholder="From"
                        />
                        <select
                          value={st.arrow}
                          onChange={(e) =>
                            updateSeq((m) => ({
                              ...m,
                              items: m.items.map((item) =>
                                item.id === st.id && item.type === 'message'
                                  ? { ...item, arrow: e.target.value as '->>' | '-->>' }
                                  : item,
                              ),
                            }))
                          }
                          className="px-2 py-1 rounded border border-slate-200 bg-slate-50"
                        >
                          <option value="->>">Solid</option>
                          <option value="-->>">Dashed</option>
                        </select>
                        <input
                          type="text"
                          value={st.to}
                          onChange={(e) =>
                            updateSeq((m) => ({
                              ...m,
                              items: m.items.map((item) =>
                                item.id === st.id && item.type === 'message'
                                  ? { ...item, to: e.target.value }
                                  : item,
                              ),
                            }))
                          }
                          className="w-24 px-2 py-1 rounded border border-slate-200 font-mono"
                          placeholder="To"
                        />
                        <input
                          type="text"
                          value={st.message}
                          onChange={(e) =>
                            updateSeq((m) => ({
                              ...m,
                              items: m.items.map((item) =>
                                item.id === st.id && item.type === 'message'
                                  ? { ...item, message: e.target.value }
                                  : item,
                              ),
                            }))
                          }
                          className="flex-1 min-w-[160px] px-2 py-1 rounded border border-slate-200"
                          placeholder="Message"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateSeq((m) => ({ ...m, items: m.items.filter((item) => item.id !== st.id) }))
                          }
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Fullscreen Lightbox Modal for Large Diagrams */}
      {fullscreen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex flex-col p-6"
          onClick={() => setFullscreen(false)}
        >
          <div
            className="flex-1 bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <GitBranch className="w-4 h-4 text-indigo-600" />
                Diagram Fullscreen View
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(50, z - 25))}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 cursor-pointer"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono min-w-[44px] text-center">{zoom}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(250, z + 25))}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 cursor-pointer"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('png')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PNG
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('svg')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-100 cursor-pointer"
                >
                  SVG
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreen(false)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Close
                </button>
              </div>
            </div>
            <div className={`flex-1 overflow-auto p-8 ${canvasBg}`}>
              <div
                style={{ width: `${zoom}%`, minWidth: zoom > 100 ? `${zoom}%` : undefined }}
                className="mermaid-svg-host mx-auto"
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            </div>
          </div>
        </div>
      )}
    </NodeViewWrapper>
  );
}

export const MermaidExtension = Node.create({
  name: 'mermaidBlock',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      code: {
        default: MERMAID_TEMPLATES.flowchart.code,
      },
      diagramTheme: {
        default: 'dark',
      },
      diagramLayout: {
        default: 'elk',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="mermaid-block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'mermaid-block' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MermaidNodeView);
  },
});
