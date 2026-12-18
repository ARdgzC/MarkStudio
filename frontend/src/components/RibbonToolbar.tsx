import React, { useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  Bold,
  CheckSquare,
  ChevronDown,
  Code,
  Code2,
  GitBranch,
  Highlighter,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  MessageSquarePlus,
  Minus,
  Quote,
  Redo2,
  Sigma,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Underline,
  Undo2,
} from 'lucide-react';
import { MERMAID_TEMPLATES } from '../utils/mermaidModel';

const FONT_SIZES = [11, 12, 13, 14, 15, 16, 18, 20, 22, 24];

interface RibbonToolbarProps {
  editor: Editor | null;
  isSlideMode: boolean;
  fontSize: number;
  onFontSizeChange: (size: number) => void;
}

export function RibbonToolbar({
  editor,
  isSlideMode,
  fontSize,
  onFontSizeChange,
}: RibbonToolbarProps) {
  const [openMenu, setOpenMenu] = useState<'diagram' | 'table' | 'callout' | null>(null);
  const [tableHover, setTableHover] = useState<{ rows: number; cols: number }>({ rows: 3, cols: 3 });

  if (!editor) return null;

  const inTable = editor.isActive('table');

  const btnClass = (active = false) =>
    `p-1.5 rounded-md text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 transition-colors cursor-pointer ${
      active ? 'bg-indigo-100 text-indigo-700 font-semibold' : ''
    }`;

  const insertBtnClass =
    'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700 transition-all shadow-2xs cursor-pointer';

  const setLink = () => {
    const previous = editor.getAttributes('link').href || '';
    const url = window.prompt('Enter link URL:', previous);
    if (url === null) return;
    if (url.trim() === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url.trim() }).run();
  };

  const currentHeading = editor.isActive('heading', { level: 1 })
    ? '1'
    : editor.isActive('heading', { level: 2 })
      ? '2'
      : editor.isActive('heading', { level: 3 })
        ? '3'
        : '0';

  return (
    <div className="no-print ui-ribbon border-b border-slate-200 bg-slate-50/95 backdrop-blur-xs relative z-20">
      {/* Main Formatting and Insert Ribbon */}
      <div className="px-3 py-2 flex flex-wrap items-center gap-1.5">
        {/* Undo / Redo */}
        <div className="flex items-center gap-0.5 pr-2 border-r border-slate-200">
          <button
            type="button"
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editor.can().undo()}
            className={`${btnClass()} disabled:opacity-35`}
            title="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editor.can().redo()}
            className={`${btnClass()} disabled:opacity-35`}
            title="Redo"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        {/* Text Style Dropdown */}
        <div className="pr-2 border-r border-slate-200">
          <select
            value={currentHeading}
            onChange={(e) => {
              const val = Number(e.target.value);
              if (val === 0) {
                editor.chain().focus().setParagraph().run();
              } else {
                editor.chain().focus().toggleHeading({ level: val as 1 | 2 | 3 }).run();
              }
            }}
            className="text-xs font-medium px-2 py-1.5 rounded-md border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-indigo-400 cursor-pointer"
          >
            <option value="0">Normal Text</option>
            <option value="1">Heading 1</option>
            <option value="2">Heading 2</option>
            <option value="3">Heading 3</option>
          </select>
        </div>

        {/* Sheet and PDF Font Size Control */}
        <div
          className="flex items-center gap-0.5 pr-2 border-r border-slate-200"
          title="Preview sheet and PDF export font size"
        >
          <button
            type="button"
            disabled={fontSize <= FONT_SIZES[0]}
            onClick={() => {
              const idx = FONT_SIZES.findIndex((s) => s >= fontSize);
              const prev = FONT_SIZES[Math.max(0, (idx === -1 ? FONT_SIZES.length : idx) - 1)];
              onFontSizeChange(prev);
            }}
            className={`${btnClass()} px-1.5 text-xs font-semibold disabled:opacity-35`}
            title="Decrease sheet font size"
          >
            A-
          </button>
          <select
            value={fontSize}
            onChange={(e) => onFontSizeChange(Number(e.target.value))}
            className="text-xs font-medium px-1.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-indigo-400 cursor-pointer"
            aria-label="Sheet and PDF font size"
          >
            {FONT_SIZES.map((s) => (
              <option key={s} value={s}>
                {s}px
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={fontSize >= FONT_SIZES[FONT_SIZES.length - 1]}
            onClick={() => {
              const next = FONT_SIZES.find((s) => s > fontSize);
              if (next) onFontSizeChange(next);
            }}
            className={`${btnClass()} px-1.5 text-xs font-semibold disabled:opacity-35`}
            title="Increase sheet font size"
          >
            A+
          </button>
        </div>

        {/* Inline Marks */}
        <div className="flex items-center gap-0.5 pr-2 border-r border-slate-200">
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={btnClass(editor.isActive('bold'))}
            title="Bold"
          >
            <Bold className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={btnClass(editor.isActive('italic'))}
            title="Italic"
          >
            <Italic className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            className={btnClass(editor.isActive('underline'))}
            title="Underline"
          >
            <Underline className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleStrike().run()}
            className={btnClass(editor.isActive('strike'))}
            title="Strikethrough"
          >
            <Strikethrough className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHighlight().run()}
            className={btnClass(editor.isActive('highlight'))}
            title="Highlight"
          >
            <Highlighter className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleCode().run()}
            className={btnClass(editor.isActive('code'))}
            title="Inline Code"
          >
            <Code className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={setLink}
            className={btnClass(editor.isActive('link'))}
            title="Insert Link"
          >
            <Link2 className="w-4 h-4" />
          </button>
        </div>

        {/* Lists and Quote */}
        <div className="flex items-center gap-0.5 pr-2 border-r border-slate-200">
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={btnClass(editor.isActive('bulletList'))}
            title="Bullet List"
          >
            <List className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={btnClass(editor.isActive('orderedList'))}
            title="Numbered List"
          >
            <ListOrdered className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleTaskList().run()}
            className={btnClass(editor.isActive('taskList'))}
            title="Checklist"
          >
            <CheckSquare className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            className={btnClass(editor.isActive('blockquote'))}
            title="Quote"
          >
            <Quote className="w-4 h-4" />
          </button>
        </div>

        {/* Visual Insert Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Diagram Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'diagram' ? null : 'diagram')}
              className={insertBtnClass}
            >
              <GitBranch className="w-3.5 h-3.5 text-indigo-600" />
              Diagram
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>
            {openMenu === 'diagram' && (
              <div className="absolute left-0 mt-1.5 w-48 rounded-xl bg-white border border-slate-200 shadow-lg py-1.5 z-30">
                {Object.entries(MERMAID_TEMPLATES).map(([key, tpl]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      editor
                        .chain()
                        .focus()
                        .insertContent({ type: 'mermaidBlock', attrs: { code: tpl.code } })
                        .run();
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 cursor-pointer"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Interactive Table Grid Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'table' ? null : 'table')}
              className={insertBtnClass}
            >
              <TableIcon className="w-3.5 h-3.5 text-emerald-600" />
              Table
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>
            {openMenu === 'table' && (
              <div className="absolute left-0 mt-1.5 p-3 rounded-xl bg-white border border-slate-200 shadow-lg z-30 w-48">
                <div className="text-[11px] font-semibold text-slate-600 mb-2">
                  Insert {tableHover.rows} x {tableHover.cols} Table
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {Array.from({ length: 36 }).map((_, idx) => {
                    const r = Math.floor(idx / 6) + 1;
                    const c = (idx % 6) + 1;
                    const active = r <= tableHover.rows && c <= tableHover.cols;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onMouseEnter={() => setTableHover({ rows: r, cols: c })}
                        onClick={() => {
                          editor
                            .chain()
                            .focus()
                            .insertTable({ rows: r, cols: c, withHeaderRow: true })
                            .run();
                          setOpenMenu(null);
                        }}
                        className={`w-5 h-5 rounded-xs border transition-colors cursor-pointer ${
                          active
                            ? 'bg-indigo-500 border-indigo-600'
                            : 'bg-slate-50 border-slate-200 hover:border-indigo-300'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Image Insert */}
          <button
            type="button"
            onClick={() => {
              editor
                .chain()
                .focus()
                .insertContent({
                  type: 'resizableImage',
                  attrs: { src: '', alt: '', caption: '', width: 80, align: 'center' },
                })
                .run();
              setOpenMenu(null);
            }}
            className={insertBtnClass}
          >
            <ImageIcon className="w-3.5 h-3.5 text-sky-600" />
            Image
          </button>

          {/* Callout Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'callout' ? null : 'callout')}
              className={insertBtnClass}
            >
              <MessageSquarePlus className="w-3.5 h-3.5 text-amber-600" />
              Callout
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>
            {openMenu === 'callout' && (
              <div className="absolute left-0 mt-1.5 w-40 rounded-xl bg-white border border-slate-200 shadow-lg py-1.5 z-30">
                {(['note', 'tip', 'important', 'warning', 'caution'] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => {
                      editor
                        .chain()
                        .focus()
                        .insertContent({
                          type: 'calloutBlock',
                          attrs: { calloutType: kind },
                          content: [
                            {
                              type: 'paragraph',
                              content: [{ type: 'text', text: 'Write your highlighted callout here...' }],
                            },
                          ],
                        })
                        .run();
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs capitalize text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 cursor-pointer"
                  >
                    {kind}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Math Equation */}
          <button
            type="button"
            onClick={() => {
              editor
                .chain()
                .focus()
                .insertContent({
                  type: 'mathBlock',
                  attrs: { latex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}' },
                })
                .run();
              setOpenMenu(null);
            }}
            className={insertBtnClass}
          >
            <Sigma className="w-3.5 h-3.5 text-indigo-600" />
            Formula
          </button>

          {/* Code Block */}
          <button
            type="button"
            onClick={() => {
              editor.chain().focus().toggleCodeBlock().run();
              setOpenMenu(null);
            }}
            className={insertBtnClass}
          >
            <Code2 className="w-3.5 h-3.5 text-slate-600" />
            Code
          </button>

          {/* Slide Break (in Document mode) */}
          {!isSlideMode && (
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().setHorizontalRule().run();
                setOpenMenu(null);
              }}
              className={insertBtnClass}
              title="Insert horizontal divider / slide break"
            >
              <Minus className="w-3.5 h-3.5 text-slate-500" />
              Slide Break
            </button>
          )}
        </div>
      </div>

      {/* Contextual Table Editing Bar */}
      {inTable && (
        <div className="px-3 py-1.5 bg-indigo-50/90 border-t border-indigo-100 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-semibold text-indigo-800 mr-1">Table Tools:</span>
          <button
            type="button"
            onClick={() => editor.chain().focus().addRowBefore().run()}
            className="px-2 py-0.5 rounded bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
          >
            + Row Above
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().addRowAfter().run()}
            className="px-2 py-0.5 rounded bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
          >
            + Row Below
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().addColumnBefore().run()}
            className="px-2 py-0.5 rounded bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
          >
            + Col Left
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().addColumnAfter().run()}
            className="px-2 py-0.5 rounded bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
          >
            + Col Right
          </button>
          <span className="w-px h-4 bg-indigo-200 mx-0.5" />
          <button
            type="button"
            onClick={() => editor.chain().focus().deleteRow().run()}
            className="px-2 py-0.5 rounded bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
          >
            Delete Row
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().deleteColumn().run()}
            className="px-2 py-0.5 rounded bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
          >
            Delete Col
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeaderRow().run()}
            className="px-2 py-0.5 rounded bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
          >
            Toggle Header
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().deleteTable().run()}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 text-white hover:bg-rose-700 ml-auto cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            Delete Table
          </button>
        </div>
      )}
    </div>
  );
}
