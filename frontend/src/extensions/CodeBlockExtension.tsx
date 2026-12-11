import React, { useState } from 'react';
import CodeBlock from '@tiptap/extension-code-block';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Check, Code2, Copy, Trash2 } from 'lucide-react';

const LANGUAGES = [
  'plaintext',
  'python',
  'javascript',
  'typescript',
  'bash',
  'json',
  'html',
  'css',
  'sql',
  'yaml',
  'markdown',
  'rust',
  'go',
];

function CodeBlockNodeView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const language = String(node.attrs.language ?? 'plaintext');
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(node.textContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <NodeViewWrapper className="my-4 rounded-xl overflow-hidden border border-slate-800 bg-slate-900 text-slate-100 shadow-sm print-avoid-break">
      <div
        className="flex items-center justify-between px-3 py-1.5 bg-slate-800/90 border-b border-slate-700/80 text-xs"
        contentEditable={false}
      >
        <div className="flex items-center gap-2">
          <Code2 className="w-3.5 h-3.5 text-indigo-400" />
          <select
            value={language}
            onChange={(e) => updateAttributes({ language: e.target.value })}
            className="no-print bg-slate-900 text-slate-200 text-xs px-2 py-0.5 rounded border border-slate-700 focus:outline-none focus:border-indigo-400 cursor-pointer"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
          <span className="hidden print:inline text-slate-300 font-mono text-xs">{language}</span>
        </div>

        <div className="no-print flex items-center gap-1">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-slate-300 hover:bg-slate-700 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={deleteNode}
            className="p-1 rounded text-slate-400 hover:bg-rose-900/60 hover:text-rose-300 cursor-pointer"
            title="Delete code block"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <pre className="p-4 text-xs leading-relaxed overflow-x-auto font-mono m-0">
        <NodeViewContent as="code" />
      </pre>
    </NodeViewWrapper>
  );
}

export const CustomCodeBlockExtension = CodeBlock.extend({
  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockNodeView);
  },
});
