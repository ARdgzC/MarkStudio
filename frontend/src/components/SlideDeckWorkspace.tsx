import React, { useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Palette,
  Plus,
  Trash2,
} from 'lucide-react';
import { VisualEditor } from './VisualEditor';

export type SlideThemeId = 'light' | 'dark' | 'ocean' | 'paper';

export const SLIDE_THEMES: Record<
  SlideThemeId,
  { label: string; stageClass: string; thumbClass: string; isDark: boolean }
> = {
  light: {
    label: 'Clean Light',
    stageClass: 'bg-white text-slate-900 border-slate-200',
    thumbClass: 'bg-white text-slate-800',
    isDark: false,
  },
  dark: {
    label: 'Executive Dark',
    stageClass: 'bg-slate-900 text-slate-100 border-slate-700 slide-theme-dark',
    thumbClass: 'bg-slate-900 text-slate-100',
    isDark: true,
  },
  ocean: {
    label: 'Ocean Gradient',
    stageClass: 'bg-gradient-to-br from-slate-900 via-indigo-950 to-sky-950 text-white border-indigo-800 slide-theme-dark',
    thumbClass: 'bg-gradient-to-br from-slate-900 to-indigo-950 text-white',
    isDark: true,
  },
  paper: {
    label: 'Warm Paper',
    stageClass: 'bg-amber-50/60 text-stone-900 border-amber-200',
    thumbClass: 'bg-amber-50 text-stone-800',
    isDark: false,
  },
};

const SLIDE_TEMPLATES: Array<{ label: string; content: string }> = [
  {
    label: 'Title Slide',
    content: '# Presentation Title\n\n### Subtitle or Speaker Name\n\n> [!NOTE]\n> Key takeaway for this presentation.',
  },
  {
    label: 'Content and Bullets',
    content: '## Key Highlights\n\n- First major point with **emphasis**\n- Second important milestone\n- Third actionable next step',
  },
  {
    label: 'Visual Diagram Slide',
    content:
      '## System Workflow\n\n```mermaid\nflowchart LR\n    A(["Idea"]) --> B["Visual Editor"]\n    B --> C(["Clean Markdown"])\n```',
  },
  {
    label: 'Comparison Table',
    content:
      '## Feature Comparison\n\n| Feature | Raw Markdown | MarkStudio |\n| --- | --- | --- |\n| Diagrams | Manual syntax | Visual builder |\n| Tables | Pipe alignment | Spreadsheet tools |\n| Slides | Plain text | Live 16:9 stage |',
  },
];

interface SlideDeckWorkspaceProps {
  slides: string[];
  activeSlideIndex: number;
  onSelectSlide: (index: number) => void;
  onChangeSlide: (index: number, nextContent: string) => void;
  onAddSlide: (templateContent?: string) => void;
  onDuplicateSlide: (index: number) => void;
  onDeleteSlide: (index: number) => void;
  onMoveSlide: (index: number, dir: -1 | 1) => void;
  docPath: string;
  theme: SlideThemeId;
  onThemeChange: (theme: SlideThemeId) => void;
  onEditorReady: (editor: Editor | null) => void;
}

function getSlideTitle(md: string, idx: number): string {
  const firstHeading = md.split('\n').find((l) => /^#{1,3}\s+/.test(l.trim()));
  if (firstHeading) {
    return firstHeading.replace(/^#{1,3}\s+/, '').trim();
  }
  const firstLine = md.split('\n').find((l) => l.trim().length > 0);
  return firstLine ? firstLine.trim().slice(0, 32) : `Slide ${idx + 1}`;
}

export function SlideDeckWorkspace({
  slides,
  activeSlideIndex,
  onSelectSlide,
  onChangeSlide,
  onAddSlide,
  onDuplicateSlide,
  onDeleteSlide,
  onMoveSlide,
  docPath,
  theme,
  onThemeChange,
  onEditorReady,
}: SlideDeckWorkspaceProps) {
  const [showTemplates, setShowTemplates] = useState(false);
  const currentTheme = SLIDE_THEMES[theme];
  const activeContent = slides[activeSlideIndex] ?? '';

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden bg-slate-200/70 ui-canvas-bg print-flow">
      {/* PowerPoint-style Slide Filmstrip */}
      <aside className="no-print w-60 shrink-0 border-r border-slate-200 bg-slate-100 flex flex-col">
        <div className="p-2.5 border-b border-slate-200 flex items-center justify-between gap-1.5 relative">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Slides ({slides.length})
          </span>
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowTemplates((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Slide
            </button>
            {showTemplates && (
              <div className="absolute right-0 mt-1.5 w-48 rounded-xl bg-white border border-slate-200 shadow-lg py-1.5 z-30">
                {SLIDE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => {
                      onAddSlide(tpl.content);
                      setShowTemplates(false);
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 cursor-pointer"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
          {slides.map((slideMd, idx) => {
            const isSelected = idx === activeSlideIndex;
            return (
              <div
                key={idx}
                onClick={() => onSelectSlide(idx)}
                className={`group rounded-xl p-1.5 transition-all cursor-pointer ${
                  isSelected ? 'bg-indigo-100 ring-2 ring-indigo-500' : 'hover:bg-slate-200/70'
                }`}
              >
                <div className="flex items-center justify-between mb-1 px-1">
                  <span className={`text-[11px] font-bold ${isSelected ? 'text-indigo-700' : 'text-slate-500'}`}>
                    {idx + 1}
                  </span>
                  <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition-opacity">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveSlide(idx, -1);
                      }}
                      className="p-0.5 rounded hover:bg-white text-slate-500 disabled:opacity-30 cursor-pointer"
                      title="Move up"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === slides.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveSlide(idx, 1);
                      }}
                      className="p-0.5 rounded hover:bg-white text-slate-500 disabled:opacity-30 cursor-pointer"
                      title="Move down"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDuplicateSlide(idx);
                      }}
                      className="p-0.5 rounded hover:bg-white text-slate-500 cursor-pointer"
                      title="Duplicate slide"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    {slides.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteSlide(idx);
                        }}
                        className="p-0.5 rounded hover:bg-rose-100 text-slate-500 hover:text-rose-600 cursor-pointer"
                        title="Delete slide"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Miniature 16:9 Thumbnail */}
                <div
                  className={`aspect-video rounded-lg border border-slate-300/80 p-2.5 overflow-hidden shadow-2xs flex flex-col justify-between ${currentTheme.thumbClass}`}
                >
                  <div className="text-[11px] font-semibold line-clamp-2 leading-snug">
                    {getSlideTitle(slideMd, idx)}
                  </div>
                  <div className="text-[9px] opacity-60 line-clamp-2 font-mono">
                    {slideMd.replace(/^#+\s+.*$/m, '').trim().slice(0, 60) || 'Empty slide'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Center 16:9 Slide Stage (interactive on screen, hidden during multi-slide PDF print) */}
      <div className="no-print flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Slide Controls Bar */}
        <div className="no-print ui-ribbon px-5 py-2 bg-white/80 border-b border-slate-200 flex items-center justify-between text-xs">
          <div className="text-slate-500 font-medium">
            Editing Slide <strong className="text-slate-800">{activeSlideIndex + 1}</strong> of {slides.length}
          </div>
          <div className="flex items-center gap-2">
            <Palette className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-slate-500">Slide Theme:</span>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              {(Object.keys(SLIDE_THEMES) as SlideThemeId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onThemeChange(id)}
                  className={`px-2 py-0.5 rounded-md text-xs transition-colors cursor-pointer ${
                    theme === id
                      ? 'bg-indigo-600 text-white font-medium shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {SLIDE_THEMES[id].label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 16:9 Canvas Area */}
        <div className="flex-1 overflow-y-auto p-8 flex items-start justify-center">
          <div
            className={`slide-canvas w-full max-w-5xl min-h-[540px] rounded-2xl border shadow-xl p-12 transition-colors ${currentTheme.stageClass}`}
          >
            <VisualEditor
              markdown={activeContent}
              docPath={docPath}
              onChange={(nextMd) => onChangeSlide(activeSlideIndex, nextMd)}
              onEditorReady={onEditorReady}
              placeholder="Design your slide visually..."
            />
          </div>
        </div>
      </div>
      {/* Full Multi-Slide Deck for PDF Export (1 slide per PDF page) */}
      <div className="hidden print-only w-full">
        {slides.map((slideMd, idx) => (
          <div
            key={`print-slide-${idx}`}
            className={`slide-canvas print-slide-page w-full p-12 border ${currentTheme.stageClass}`}
          >
            <VisualEditor
              markdown={slideMd}
              docPath={docPath}
              onChange={() => {}}
              editable={false}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
