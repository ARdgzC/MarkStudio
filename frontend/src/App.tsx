import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  Columns2,
  Contrast,
  Download,
  FileDown,
  FileText,
  FolderOpen,
  Mail,
  Moon,
  PanelLeft,
  Play,
  Presentation,
  Save,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  createMarkdownFile,
  deleteMarkdownFile,
  downloadMarkdownFile,
  fetchFileTree,
  pickFileDialog,
  pickFolderDialog,
  readMarkdownFile,
  saveMarkdownFile,
  setWorkspace,
  type FileNode,
} from './api';
import { FileSidebar } from './components/FileSidebar';
import { RibbonToolbar } from './components/RibbonToolbar';
import { VisualEditor } from './components/VisualEditor';
import { SlideDeckWorkspace, type SlideThemeId } from './components/SlideDeckWorkspace';
import { PresentModal } from './components/PresentModal';
import { joinMarkdownSlides, splitMarkdownSlides } from './utils/markdown';
import { copyMarkdownForEmail } from './utils/copyForEmail';

type ViewMode = 'document' | 'slides' | 'split' | 'raw';

const NEW_DOC_TEMPLATE = `# New Document

Write your ideas here like in Word, and insert visual **Diagrams**, **Tables**, **Images**, **Callouts**, or **Math Formulas** using the toolbar above.

> [!TIP]
> Double-click any diagram or math formula to open its visual builder.
`;

const NEW_DECK_TEMPLATE = `# Welcome to Your Slide Deck

### Visual Markdown Presentations

> [!NOTE]
> Use the left panel to add, reorder, or duplicate slides.

---

## Visual Architecture

\`\`\`mermaid
flowchart LR
    A(["Design Visually"]) --> B["Auto-Generate Markdown"]
    B --> C(["Present Anywhere"])
\`\`\`

---

## Key Metrics

| Metric | Q1 | Q2 | Q3 |
| --- | --- | --- | --- |
| Active Users | 1,200 | 3,400 | 7,800 |
| Satisfaction | 94% | 96% | 98% |
`;

function findFirstFile(nodes: FileNode[]): string | null {
  for (const n of nodes) {
    if (n.type === 'file') return n.path;
    if (n.children) {
      const found = findFirstFile(n.children);
      if (found) return found;
    }
  }
  return null;
}

export default function App() {
  const [workspace, setWorkspacePath] = useState<string>('');
  const [tree, setTree] = useState<FileNode[]>([]);
  const [activePath, setActivePath] = useState<string>('');
  const [markdown, setMarkdown] = useState<string>('');
  const [savedMarkdown, setSavedMarkdown] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);

  const [mode, setMode] = useState<ViewMode>('document');
  const [activeSlideIndex, setActiveSlideIndex] = useState<number>(0);
  const [slideTheme, setSlideTheme] = useState<SlideThemeId>('light');
  const [presenting, setPresenting] = useState<boolean>(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [statusError, setStatusError] = useState<string>('');
  const [emailCopyState, setEmailCopyState] = useState<'idle' | 'copying' | 'copied'>('idle');
  const [uiDark, setUiDark] = useState<boolean>(() => localStorage.getItem('ms_ui_dark') === '1');
  const [sheetDark, setSheetDark] = useState<boolean>(() => localStorage.getItem('ms_sheet_dark') === '1');
  const [fontSize, setFontSize] = useState<number>(() => {
    const saved = Number(localStorage.getItem('ms_sheet_font_size'));
    return Number.isFinite(saved) && saved >= 11 && saved <= 24 ? saved : 16;
  });
  const [repeatTableHeaders, setRepeatTableHeaders] = useState<boolean>(
    () => localStorage.getItem('ms_pdf_repeat_headers') !== '0',
  );
  const [pdfMenuOpen, setPdfMenuOpen] = useState<boolean>(false);

  useEffect(() => {
    localStorage.setItem('ms_ui_dark', uiDark ? '1' : '0');
  }, [uiDark]);

  useEffect(() => {
    localStorage.setItem('ms_sheet_dark', sheetDark ? '1' : '0');
  }, [sheetDark]);

  useEffect(() => {
    localStorage.setItem('ms_sheet_font_size', String(fontSize));
  }, [fontSize]);

  useEffect(() => {
    localStorage.setItem('ms_pdf_repeat_headers', repeatTableHeaders ? '1' : '0');
  }, [repeatTableHeaders]);

  const isDirty = markdown !== savedMarkdown;

  const slides = useMemo(() => splitMarkdownSlides(markdown), [markdown]);

  // Keep activeSlideIndex in bounds
  useEffect(() => {
    if (activeSlideIndex >= slides.length) {
      setActiveSlideIndex(Math.max(0, slides.length - 1));
    }
  }, [slides.length, activeSlideIndex]);

  const loadFile = useCallback(async (path: string) => {
    try {
      const res = await readMarkdownFile(path);
      setActivePath(res.path);
      setMarkdown(res.content);
      setSavedMarkdown(res.content);
      setActiveSlideIndex(0);
      setStatusError('');
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Failed to load file');
    }
  }, []);

  const refreshTree = useCallback(
    async (selectFirstIfEmpty = false) => {
      try {
        const res = await fetchFileTree();
        setWorkspacePath(res.workspace);
        setTree(res.tree);
        if (selectFirstIfEmpty) {
          const first = findFirstFile(res.tree);
          if (first) {
            await loadFile(first);
          } else {
            setActivePath('');
            setMarkdown('');
            setSavedMarkdown('');
          }
        }
      } catch (err) {
        setStatusError(err instanceof Error ? err.message : 'Could not connect to backend');
      }
    },
    [loadFile],
  );

  useEffect(() => {
    refreshTree(true);
  }, [refreshTree]);

  const handleSave = useCallback(async () => {
    if (!activePath || saving) return;
    setSaving(true);
    try {
      await saveMarkdownFile(activePath, markdown);
      setSavedMarkdown(markdown);
      setStatusError('');
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }, [activePath, markdown, saving]);

  // Ctrl+S / Cmd+S shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave]);

  const handleCreateDoc = async (name: string, kind: 'doc' | 'slides') => {
    const template = kind === 'slides' ? NEW_DECK_TEMPLATE : NEW_DOC_TEMPLATE;
    const res = await createMarkdownFile(name, template);
    await refreshTree(false);
    await loadFile(res.path);
    setMode(kind === 'slides' ? 'slides' : 'document');
  };

  const handleDeleteFile = async (path: string) => {
    await deleteMarkdownFile(path);
    await refreshTree(path === activePath);
  };

  const handleChangeWorkspace = async (newPath: string) => {
    await setWorkspace(newPath);
    await refreshTree(true);
  };

  const handlePickFolder = async () => {
    try {
      const res = await pickFolderDialog();
      if (!res.cancelled) {
        await refreshTree(true);
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Could not open folder picker');
    }
  };

  const handlePickFile = async () => {
    try {
      const res = await pickFileDialog();
      if (!res.cancelled && res.path) {
        await refreshTree(false);
        await loadFile(res.path);
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Could not open file picker');
    }
  };

  // Slide manipulation helpers
  const handleChangeSlide = (idx: number, nextContent: string) => {
    const nextSlides = [...slides];
    nextSlides[idx] = nextContent;
    setMarkdown(joinMarkdownSlides(nextSlides));
  };

  const handleAddSlide = (templateContent?: string) => {
    const nextSlides = [...slides];
    const insertAt = activeSlideIndex + 1;
    nextSlides.splice(insertAt, 0, templateContent ?? '## New Slide\n\nStart adding visual blocks here.');
    setMarkdown(joinMarkdownSlides(nextSlides));
    setActiveSlideIndex(insertAt);
  };

  const handleDuplicateSlide = (idx: number) => {
    const nextSlides = [...slides];
    nextSlides.splice(idx + 1, 0, slides[idx]);
    setMarkdown(joinMarkdownSlides(nextSlides));
    setActiveSlideIndex(idx + 1);
  };

  const handleDeleteSlide = (idx: number) => {
    if (slides.length <= 1) return;
    const nextSlides = slides.filter((_, i) => i !== idx);
    setMarkdown(joinMarkdownSlides(nextSlides));
    setActiveSlideIndex(Math.max(0, idx - 1));
  };

  const handleMoveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= slides.length) return;
    const nextSlides = [...slides];
    const [moved] = nextSlides.splice(idx, 1);
    nextSlides.splice(target, 0, moved);
    setMarkdown(joinMarkdownSlides(nextSlides));
    setActiveSlideIndex(target);
  };

  const handleCopyForEmail = async () => {
    if (!activePath || emailCopyState === 'copying') return;
    setEmailCopyState('copying');
    setStatusError('');
    try {
      const targetMd = mode === 'slides' ? slides[activeSlideIndex] ?? markdown : markdown;
      const liveDoc = mode !== 'raw' && editor ? editor.getJSON() : null;
      await copyMarkdownForEmail(targetMd, activePath, liveDoc);
      setEmailCopyState('copied');
      setTimeout(() => setEmailCopyState('idle'), 2200);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Could not copy for email');
      setEmailCopyState('idle');
    }
  };

  const handleExportPdf = () => {
    if (!activePath) return;
    setPdfMenuOpen(false);
    const prevTitle = document.title;
    const cleanName = activePath.split('/').pop()?.replace(/\.(md|markdown)$/i, '') || 'document';
    document.title = cleanName;

    const runPrint = () => {
      const promoted: Array<{ thead: HTMLTableSectionElement; tbody: HTMLTableSectionElement; row: HTMLTableRowElement }> = [];

      if (repeatTableHeaders) {
        const tables = document.querySelectorAll('.ProseMirror table');
        tables.forEach((table) => {
          if (table.querySelector('thead')) return;
          const tbody = table.querySelector('tbody');
          const firstRow = tbody?.querySelector('tr');
          if (!tbody || !firstRow) return;
          if (firstRow.querySelector('th')) {
            const thead = document.createElement('thead');
            thead.appendChild(firstRow);
            table.insertBefore(thead, tbody);
            promoted.push({ thead, tbody, row: firstRow });
          }
        });
      }

      let restored = false;
      const cleanup = () => {
        if (restored) return;
        restored = true;
        for (const { thead, tbody, row } of promoted) {
          tbody.insertBefore(row, tbody.firstChild);
          thead.remove();
        }
        document.title = prevTitle;
        window.removeEventListener('afterprint', cleanup);
      };

      window.addEventListener('afterprint', cleanup);
      window.print();
      setTimeout(cleanup, 1000);
    };

    if (mode === 'raw') {
      setMode('document');
      setTimeout(runPrint, 350);
      return;
    }
    runPrint();
  };

  const modeBtnClass = (m: ViewMode) =>
    `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
      mode === m
        ? uiDark
          ? 'bg-indigo-600 text-white shadow-xs'
          : 'bg-white text-indigo-700 shadow-xs'
        : uiDark
          ? 'text-slate-300 hover:text-white'
          : 'text-slate-600 hover:text-slate-900'
    }`;

  return (
    <div
      style={{ '--sheet-font-size': `${fontSize}px` } as React.CSSProperties}
      className={`h-screen w-screen flex flex-col overflow-hidden bg-slate-100 print-flow ${
        uiDark ? 'ui-dark' : ''
      } ${!repeatTableHeaders ? 'print-no-repeat-headers' : ''}`}
    >
      {/* Top Application Header */}
      <header className="no-print h-13 shrink-0 bg-white border-b border-slate-200 px-3 flex items-center justify-between gap-3 z-30">
        {/* Left: Sidebar Toggle + Brand + Active File */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 ui-text-muted cursor-pointer"
            title="Toggle files sidebar"
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 pr-2 border-r border-slate-200/70">
            <img
              src="./favicon.svg"
              alt="MarkStudio"
              className="w-7 h-7 rounded-lg shadow-xs shrink-0"
            />
            <span className="font-bold text-sm tracking-tight text-slate-900 ui-text-primary hidden sm:inline">
              MarkStudio
            </span>
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-semibold text-slate-700 ui-text-primary truncate max-w-[200px]">
              {activePath || 'No file selected'}
            </span>
            {activePath && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                  isDirty
                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                {!isDirty && <CheckCircle2 className="w-3 h-3" />}
                {saving ? 'Saving...' : isDirty ? 'Unsaved' : 'Saved'}
              </span>
            )}
          </div>
        </div>

        {/* Center: Mode Switcher */}
        <div className="flex items-center rounded-lg bg-slate-100 ui-muted-bg p-1 border border-slate-200/80">
          <button type="button" onClick={() => setMode('document')} className={modeBtnClass('document')}>
            <FileText className="w-3.5 h-3.5" />
            Document
          </button>
          <button type="button" onClick={() => setMode('slides')} className={modeBtnClass('slides')}>
            <Presentation className="w-3.5 h-3.5" />
            Slides
          </button>
          <button type="button" onClick={() => setMode('split')} className={modeBtnClass('split')}>
            <Columns2 className="w-3.5 h-3.5" />
            Split MD
          </button>
          <button type="button" onClick={() => setMode('raw')} className={modeBtnClass('raw')}>
            <Code2 className="w-3.5 h-3.5" />
            Raw MD
          </button>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-1.5">
          {/* Independent UI Dark Mode Toggle */}
          <button
            type="button"
            onClick={() => setUiDark((v) => !v)}
            className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:border-indigo-400 hover:text-indigo-700 ui-surface transition-colors cursor-pointer"
            title={uiDark ? 'Switch UI to Light Mode' : 'Switch UI to Dark Mode'}
          >
            {uiDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          {/* Independent Document Sheet Dark Mode Toggle */}
          <button
            type="button"
            onClick={() => setSheetDark((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              sheetDark
                ? 'bg-slate-800 border-slate-600 text-slate-100 hover:bg-slate-700'
                : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-400 hover:text-indigo-700 ui-surface'
            }`}
            title={sheetDark ? 'Switch Sheet Paper to Light' : 'Switch Sheet Paper to Dark'}
          >
            <Contrast className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{sheetDark ? 'Dark Sheet' : 'Light Sheet'}</span>
          </button>

          <button
            type="button"
            onClick={handlePickFile}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:border-indigo-400 hover:text-indigo-700 ui-surface transition-colors cursor-pointer"
            title="Open a local .md file"
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-500" />
            Open
          </button>

          <button
            type="button"
            disabled={!activePath}
            onClick={() => setPresenting(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-700 text-white hover:bg-indigo-800 disabled:opacity-40 shadow-xs transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Present
          </button>

          <button
            type="button"
            disabled={!activePath || !isDirty || saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 shadow-xs transition-colors cursor-pointer"
            title="Save (Ctrl+S)"
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>

          <button
            type="button"
            disabled={!activePath}
            onClick={() => downloadMarkdownFile(activePath, markdown)}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:border-indigo-400 hover:text-indigo-700 ui-surface disabled:opacity-40 transition-colors cursor-pointer"
            title="Download .md file"
          >
            <Download className="w-3.5 h-3.5 text-indigo-600" />
            <span className="hidden xl:inline">.md</span>
          </button>

          <button
            type="button"
            disabled={!activePath || emailCopyState === 'copying'}
            onClick={handleCopyForEmail}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:border-indigo-400 hover:text-indigo-700 ui-surface disabled:opacity-40 transition-colors cursor-pointer"
            title="Copy formatted HTML with embedded diagram PNGs for Gmail, Outlook, or Thunderbird"
          >
            {emailCopyState === 'copied' ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Mail className="w-3.5 h-3.5 text-indigo-600" />
            )}
            <span>
              {emailCopyState === 'copying'
                ? 'Copying...'
                : emailCopyState === 'copied'
                  ? 'Copied!'
                  : 'Copy for Email'}
            </span>
          </button>

          <div className="relative inline-flex">
            <button
              type="button"
              disabled={!activePath}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-l-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:border-indigo-400 hover:text-indigo-700 ui-surface disabled:opacity-40 transition-colors cursor-pointer"
              title="Export rendered preview as PDF"
            >
              <FileDown className="w-3.5 h-3.5 text-rose-500" />
              Export PDF
            </button>
            <button
              type="button"
              disabled={!activePath}
              onClick={() => setPdfMenuOpen((v) => !v)}
              className="px-1.5 py-1.5 rounded-r-lg text-xs bg-white border border-l-0 border-slate-200 text-slate-500 hover:border-indigo-400 hover:text-indigo-700 ui-surface disabled:opacity-40 transition-colors cursor-pointer"
              title="PDF export options"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {pdfMenuOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-64 rounded-xl bg-white border border-slate-200 shadow-lg p-3 z-40 text-slate-800 space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  PDF Export Options
                </div>
                <label className="flex items-start gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={repeatTableHeaders}
                    onChange={(e) => setRepeatTableHeaders(e.target.checked)}
                    className="mt-0.5 rounded accent-indigo-600"
                  />
                  <span>
                    <strong className="block text-slate-800">Repeat table headers on new pages</strong>
                    <span className="text-[11px] text-slate-500">
                      When off, split tables show a clean top border only.
                    </span>
                  </span>
                </label>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  Export PDF Now
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {statusError && (
        <div className="no-print bg-rose-50 border-b border-rose-200 px-4 py-1.5 text-xs text-rose-700">
          {statusError}
        </div>
      )}

      {/* Main Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden print-flow">
        {sidebarOpen && (
          <FileSidebar
            workspace={workspace}
            tree={tree}
            activePath={activePath}
            onSelectFile={loadFile}
            onCreateDoc={handleCreateDoc}
            onDeleteFile={handleDeleteFile}
            onChangeWorkspace={handleChangeWorkspace}
            onPickFolder={handlePickFolder}
            onPickFile={handlePickFile}
            onRefresh={() => refreshTree(false)}
          />
        )}

        <main className="flex-1 flex flex-col min-w-0 overflow-hidden print-flow">
          {!activePath ? (
            <div className="flex-1 flex items-center justify-center p-8 text-center">
              <div className="max-w-md space-y-3">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center">
                  <Sparkles className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-bold text-slate-800">Welcome to MarkStudio</h2>
                <p className="text-sm text-slate-500">
                  Select a Markdown file from the left sidebar or create a new Document or Slide Deck to start editing visually.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Word / PowerPoint Visual Ribbon (hidden in pure Raw MD mode) */}
              {mode !== 'raw' && (
                <RibbonToolbar
                  editor={editor}
                  isSlideMode={mode === 'slides'}
                  fontSize={fontSize}
                  onFontSizeChange={setFontSize}
                />
              )}

              {/* Mode: Word-like Document */}
              {mode === 'document' && (
                <div className="flex-1 overflow-y-auto p-6 md:p-10 bg-slate-100 ui-canvas-bg print-flow">
                  <div
                    className={`max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200/90 shadow-md min-h-[820px] px-10 py-12 md:px-16 md:py-14 print-document-sheet transition-colors ${
                      sheetDark ? 'sheet-dark' : ''
                    }`}
                  >
                    <VisualEditor
                      markdown={markdown}
                      docPath={activePath}
                      onChange={setMarkdown}
                      onEditorReady={setEditor}
                    />
                  </div>
                </div>
              )}

              {/* Mode: PowerPoint-like Slide Deck */}
              {mode === 'slides' && (
                <SlideDeckWorkspace
                  slides={slides}
                  activeSlideIndex={activeSlideIndex}
                  onSelectSlide={setActiveSlideIndex}
                  onChangeSlide={handleChangeSlide}
                  onAddSlide={handleAddSlide}
                  onDuplicateSlide={handleDuplicateSlide}
                  onDeleteSlide={handleDeleteSlide}
                  onMoveSlide={handleMoveSlide}
                  docPath={activePath}
                  theme={slideTheme}
                  onThemeChange={setSlideTheme}
                  onEditorReady={setEditor}
                />
              )}

              {/* Mode: Split Visual + Live Markdown */}
              {mode === 'split' && (
                <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 min-h-0 overflow-hidden print-flow">
                  <div className="overflow-y-auto p-6 bg-slate-100 ui-canvas-bg border-r border-slate-200 print-flow">
                    <div
                      className={`bg-white rounded-xl border border-slate-200 shadow-sm min-h-full p-8 print-document-sheet transition-colors ${
                        sheetDark ? 'sheet-dark' : ''
                      }`}
                    >
                      <VisualEditor
                        markdown={markdown}
                        docPath={activePath}
                        onChange={setMarkdown}
                        onEditorReady={setEditor}
                      />
                    </div>
                  </div>
                  <div className="no-print flex flex-col min-h-0 bg-slate-900">
                    <div className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 border-b border-slate-800 bg-slate-950/60">
                      Live Markdown Output
                    </div>
                    <textarea
                      value={markdown}
                      onChange={(e) => setMarkdown(e.target.value)}
                      spellCheck={false}
                      className="flex-1 w-full p-5 bg-slate-900 text-slate-100 font-mono text-xs leading-relaxed resize-none focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Mode: Raw Markdown */}
              {mode === 'raw' && (
                <div className="flex-1 flex flex-col min-h-0 bg-slate-900">
                  <div className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 border-b border-slate-800 bg-slate-950/60">
                    Raw Markdown Source ({activePath})
                  </div>
                  <textarea
                    value={markdown}
                    onChange={(e) => setMarkdown(e.target.value)}
                    spellCheck={false}
                    className="flex-1 w-full p-6 bg-slate-900 text-slate-100 font-mono text-sm leading-relaxed resize-none focus:outline-none"
                  />
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Fullscreen PowerPoint Presentation Modal */}
      {presenting && (
        <PresentModal
          slides={slides}
          initialIndex={mode === 'slides' ? activeSlideIndex : 0}
          docPath={activePath}
          theme={slideTheme}
          onClose={() => setPresenting(false)}
        />
      )}
    </div>
  );
}
