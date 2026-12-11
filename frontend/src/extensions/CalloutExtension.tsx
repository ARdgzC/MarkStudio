import React from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Trash2 } from 'lucide-react';

const CALLOUT_STYLES: Record<
  string,
  { label: string; bg: string; border: string; swatch: string; ring: string }
> = {
  note: {
    label: 'Blue (Note)',
    bg: 'bg-sky-50',
    border: 'border-sky-500',
    swatch: 'bg-sky-400',
    ring: 'ring-sky-500',
  },
  tip: {
    label: 'Green (Tip)',
    bg: 'bg-emerald-50',
    border: 'border-emerald-500',
    swatch: 'bg-emerald-400',
    ring: 'ring-emerald-500',
  },
  important: {
    label: 'Purple (Important)',
    bg: 'bg-violet-50',
    border: 'border-violet-500',
    swatch: 'bg-violet-400',
    ring: 'ring-violet-500',
  },
  warning: {
    label: 'Amber (Warning)',
    bg: 'bg-amber-50',
    border: 'border-amber-500',
    swatch: 'bg-amber-400',
    ring: 'ring-amber-500',
  },
  caution: {
    label: 'Red (Caution)',
    bg: 'bg-rose-50',
    border: 'border-rose-500',
    swatch: 'bg-rose-400',
    ring: 'ring-rose-500',
  },
};

function CalloutNodeView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const kind = String(node.attrs.calloutType ?? 'note').toLowerCase();
  const style = CALLOUT_STYLES[kind] ?? CALLOUT_STYLES.note;

  return (
    <NodeViewWrapper
      data-type="callout-block"
      className={`group relative my-4 rounded-l-none rounded-r-xl border-l-4 ${style.border} ${style.bg} px-5 py-4 text-slate-900 print-avoid-break transition-colors`}
    >
      {/* Hover-only floating color swatch picker and delete button (hidden in PDF/print) */}
      <div
        contentEditable={false}
        className="no-print absolute top-2 right-2 z-10 flex items-center gap-1.5 rounded-lg bg-white/90 backdrop-blur-xs border border-slate-200/80 px-2 py-1 shadow-xs opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity"
      >
        {Object.entries(CALLOUT_STYLES).map(([key, item]) => (
          <button
            key={key}
            type="button"
            title={item.label}
            onClick={() => updateAttributes({ calloutType: key })}
            className={`w-3.5 h-3.5 rounded-full ${item.swatch} cursor-pointer transition-transform hover:scale-110 ${
              kind === key ? `ring-2 ring-offset-1 ${item.ring}` : 'opacity-75 hover:opacity-100'
            }`}
          />
        ))}
        <span className="w-px h-3.5 bg-slate-200 mx-0.5" />
        <button
          type="button"
          onClick={deleteNode}
          className="p-0.5 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
          title="Remove note box"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      <NodeViewContent className="text-sm leading-relaxed [&>p]:m-0" />
    </NodeViewWrapper>
  );
}

export const CalloutExtension = Node.create({
  name: 'calloutBlock',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      calloutType: {
        default: 'note',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="callout-block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'callout-block' }), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutNodeView);
  },
});
