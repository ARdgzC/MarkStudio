import React, { useRef, useState } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Image as ImageIcon,
  Link2,
  Trash2,
  Upload,
} from 'lucide-react';
import { resolveAssetUrl, uploadImageAsset } from '../api';

interface ResizableImageOptions {
  getDocPath: () => string;
}

function ResizableImageNodeView({ node, updateAttributes, deleteNode, selected, extension }: NodeViewProps) {
  const src = String(node.attrs.src ?? '');
  const alt = String(node.attrs.alt ?? '');
  const caption = String(node.attrs.caption ?? '');
  const width = Number(node.attrs.width ?? 100);
  const align = String(node.attrs.align ?? 'center') as 'left' | 'center' | 'right';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [urlInput, setUrlInput] = useState(src);
  const [showUrlEdit, setShowUrlEdit] = useState(!src);
  const [uploading, setUploading] = useState(false);

  const getDocPath = (extension.options as ResizableImageOptions).getDocPath;
  const displayUrl = resolveAssetUrl(src, getDocPath ? getDocPath() : '');

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const parentWidth = containerRef.current?.parentElement?.clientWidth || 700;
    const startWidthPx = (width / 100) * parentWidth;

    const onMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientX - startX;
      const nextPx = Math.max(120, Math.min(parentWidth, startWidthPx + delta));
      const nextPct = Math.round((nextPx / parentWidth) * 100);
      updateAttributes({ width: Math.max(15, Math.min(100, nextPct)) });
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    try {
      const res = await uploadImageAsset(file, getDocPath ? getDocPath() : '');
      updateAttributes({
        src: res.markdown_path,
        alt: alt || file.name.replace(/\.[^.]+$/, ''),
      });
      setUrlInput(res.markdown_path);
      setShowUrlEdit(false);
    } catch (err) {
      console.error('Upload failed', err);
    } finally {
      setUploading(false);
    }
  };

  const alignClass =
    align === 'left' ? 'items-start' : align === 'right' ? 'items-end' : 'items-center';

  return (
    <NodeViewWrapper
      ref={containerRef}
      className={`my-4 flex flex-col ${alignClass} group print-avoid-break`}
      contentEditable={false}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFileUpload(f);
        }}
      />

      {!src || showUrlEdit ? (
        <div className="w-full max-w-lg rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center space-y-3 text-slate-800">
          <div className="flex justify-center">
            <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center">
              <ImageIcon className="w-5 h-5" />
            </div>
          </div>
          <div className="text-sm font-medium">Add an Image</div>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {uploading ? 'Uploading...' : 'Upload from Computer'}
            </button>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Or paste an image URL (https://...)"
              className="flex-1 text-xs px-3 py-1.5 rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-indigo-400"
            />
            <button
              type="button"
              onClick={() => {
                if (urlInput.trim()) {
                  updateAttributes({ src: urlInput.trim() });
                  setShowUrlEdit(false);
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-medium hover:bg-slate-900 cursor-pointer"
            >
              Apply
            </button>
            {src && (
              <button
                type="button"
                onClick={() => setShowUrlEdit(false)}
                className="px-2 py-1.5 rounded-lg text-xs text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          style={{ width: `${width}%` }}
          className={`relative rounded-xl transition-all ${
            selected ? 'ring-2 ring-indigo-500 ring-offset-2' : ''
          }`}
        >
          {/* Floating Image Toolbar */}
          <div className="no-print absolute -top-10 left-1/2 -translate-x-1/2 z-20 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900/95 text-white shadow-lg text-xs whitespace-nowrap">
            <button
              type="button"
              onClick={() => updateAttributes({ align: 'left' })}
              className={`p-1 rounded cursor-pointer ${align === 'left' ? 'bg-indigo-600' : 'hover:bg-slate-700'}`}
              title="Align Left"
            >
              <AlignLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => updateAttributes({ align: 'center' })}
              className={`p-1 rounded cursor-pointer ${align === 'center' ? 'bg-indigo-600' : 'hover:bg-slate-700'}`}
              title="Align Center"
            >
              <AlignCenter className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => updateAttributes({ align: 'right' })}
              className={`p-1 rounded cursor-pointer ${align === 'right' ? 'bg-indigo-600' : 'hover:bg-slate-700'}`}
              title="Align Right"
            >
              <AlignRight className="w-3.5 h-3.5" />
            </button>

            <span className="w-px h-4 bg-slate-700 mx-0.5" />

            {[35, 60, 80, 100].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => updateAttributes({ width: pct })}
                className={`px-1.5 py-0.5 rounded text-[11px] cursor-pointer ${
                  width === pct ? 'bg-indigo-600 font-semibold' : 'hover:bg-slate-700'
                }`}
              >
                {pct}%
              </button>
            ))}

            <span className="w-px h-4 bg-slate-700 mx-0.5" />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-1 rounded hover:bg-slate-700 cursor-pointer"
              title="Replace image"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowUrlEdit(true)}
              className="p-1 rounded hover:bg-slate-700 cursor-pointer"
              title="Edit URL"
            >
              <Link2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={deleteNode}
              className="p-1 rounded hover:bg-rose-600 cursor-pointer"
              title="Delete image"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <img
            src={displayUrl}
            alt={alt}
            className="w-full h-auto rounded-lg shadow-sm border border-slate-200/80 block select-none"
            draggable={false}
          />

          {/* Drag Resize Handle */}
          <div
            onMouseDown={startResize}
            title="Drag to resize image"
            className="no-print absolute right-1.5 top-1/2 -translate-y-1/2 w-2.5 h-12 rounded-full bg-indigo-600/80 hover:bg-indigo-600 border-2 border-white shadow cursor-ew-resize opacity-0 group-hover:opacity-100 transition-opacity"
          />

          {/* Editable Caption */}
          <input
            type="text"
            value={caption}
            onChange={(e) => updateAttributes({ caption: e.target.value, alt: e.target.value })}
            placeholder="Add an image caption..."
            className="mt-1.5 w-full text-center text-xs text-slate-500 bg-transparent border-none focus:outline-none focus:text-slate-800 placeholder:text-slate-300"
          />
        </div>
      )}
    </NodeViewWrapper>
  );
}

export const ResizableImageExtension = Node.create<ResizableImageOptions>({
  name: 'resizableImage',
  group: 'block',
  atom: true,
  draggable: true,

  addOptions() {
    return {
      getDocPath: () => '',
    };
  },

  addAttributes() {
    return {
      src: { default: '' },
      alt: { default: '' },
      caption: { default: '' },
      width: { default: 80 },
      align: { default: 'center' },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="resizable-image"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'resizable-image' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ResizableImageNodeView);
  },
});
