import React, { useMemo, useRef, useState } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import katex from 'katex';
import { Sigma, Trash2, Wand2, X } from 'lucide-react';

const MATH_PALETTE = [
  { label: 'a / b', snippet: '\\frac{a}{b}', title: 'Fraction' },
  { label: '√x', snippet: '\\sqrt{x}', title: 'Square Root' },
  { label: 'xⁿ', snippet: 'x^{n}', title: 'Exponent' },
  { label: 'xᵢ', snippet: 'x_{i}', title: 'Subscript' },
  { label: '∑', snippet: '\\sum_{i=1}^{n} x_i', title: 'Summation' },
  { label: '∫', snippet: '\\int_{a}^{b} f(x)\\,dx', title: 'Integral' },
  { label: 'lim', snippet: '\\lim_{x \\to \\infty}', title: 'Limit' },
  { label: 'Matrix', snippet: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}', title: '2x2 Matrix' },
  { label: '±', snippet: '\\pm ', title: 'Plus or Minus' },
  { label: '×', snippet: '\\times ', title: 'Multiply' },
  { label: '≠', snippet: '\\neq ', title: 'Not Equal' },
  { label: '≤', snippet: '\\leq ', title: 'Less or Equal' },
  { label: '≥', snippet: '\\geq ', title: 'Greater or Equal' },
  { label: '∞', snippet: '\\infty ', title: 'Infinity' },
  { label: 'π', snippet: '\\pi ', title: 'Pi' },
  { label: 'θ', snippet: '\\theta ', title: 'Theta' },
  { label: 'α', snippet: '\\alpha ', title: 'Alpha' },
  { label: 'β', snippet: '\\beta ', title: 'Beta' },
  { label: 'σ', snippet: '\\sigma ', title: 'Sigma' },
];

function MathNodeView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const latex = String(node.attrs.latex ?? '');
  const [isEditing, setIsEditing] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const rendered = useMemo(() => {
    try {
      return {
        html: katex.renderToString(latex || 'E = mc^2', {
          displayMode: true,
          throwOnError: false,
        }),
        error: '',
      };
    } catch (err) {
      return {
        html: '',
        error: err instanceof Error ? err.message : 'Invalid formula',
      };
    }
  }, [latex]);

  const insertSnippet = (snippet: string) => {
    const el = inputRef.current;
    if (!el) {
      updateAttributes({ latex: `${latex} ${snippet}`.trim() });
      return;
    }
    const start = el.selectionStart ?? latex.length;
    const end = el.selectionEnd ?? latex.length;
    const next = latex.slice(0, start) + snippet + latex.slice(end);
    updateAttributes({ latex: next });
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  return (
    <NodeViewWrapper
      className={`my-4 rounded-xl border transition-all bg-white text-slate-900 shadow-sm print-avoid-break print:border-0 print:shadow-none ${
        selected || isEditing ? 'border-indigo-400 ring-2 ring-indigo-100 print:ring-0' : 'border-slate-200 hover:border-slate-300'
      }`}
      contentEditable={false}
    >
      <div className="no-print flex items-center justify-between px-3 py-1.5 border-b border-slate-100 bg-slate-50/80 rounded-t-xl">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
          <Sigma className="w-3.5 h-3.5 text-indigo-600" />
          <span>Math Formula</span>
        </div>
        <div className="flex items-center gap-1">
          {!isEditing ? (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
            >
              <Wand2 className="w-3 h-3" />
              Edit Formula
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="p-1 rounded text-slate-500 hover:bg-slate-200/70 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={deleteNode}
            className="p-1 rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
            title="Delete formula"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        className="px-6 py-4 flex justify-center items-center overflow-x-auto cursor-pointer"
        onDoubleClick={() => setIsEditing(true)}
      >
        {rendered.error ? (
          <span className="text-xs text-rose-600">{rendered.error}</span>
        ) : (
          <div dangerouslySetInnerHTML={{ __html: rendered.html }} />
        )}
      </div>

      {isEditing && (
        <div className="no-print border-t border-slate-200 bg-slate-50/70 p-3.5 rounded-b-xl space-y-2.5">
          <div className="flex flex-wrap gap-1">
            {MATH_PALETTE.map((btn) => (
              <button
                key={btn.title}
                type="button"
                title={btn.title}
                onClick={() => insertSnippet(btn.snippet)}
                className="px-2 py-1 rounded border border-slate-200 bg-white hover:border-indigo-400 hover:bg-indigo-50 text-xs font-medium text-slate-700 cursor-pointer"
              >
                {btn.label}
              </button>
            ))}
          </div>
          <textarea
            ref={inputRef}
            value={latex}
            onChange={(e) => updateAttributes({ latex: e.target.value })}
            rows={2}
            placeholder="Type or click symbols above..."
            className="w-full font-mono text-xs p-2.5 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
          />
        </div>
      )}
    </NodeViewWrapper>
  );
}

export const MathExtension = Node.create({
  name: 'mathBlock',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      latex: {
        default: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="math-block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'math-block' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathNodeView);
  },
});
