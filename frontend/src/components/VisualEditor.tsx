import React, { useEffect, useRef } from 'react';
import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Highlight from '@tiptap/extension-highlight';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';

import { MermaidExtension } from '../extensions/MermaidExtension';
import { MathExtension } from '../extensions/MathExtension';
import { ResizableImageExtension } from '../extensions/ResizableImageExtension';
import { CalloutExtension } from '../extensions/CalloutExtension';
import { CustomCodeBlockExtension } from '../extensions/CodeBlockExtension';
import { markdownToTiptap, tiptapToMarkdown } from '../utils/markdown';
import { uploadImageAsset } from '../api';

interface VisualEditorProps {
  markdown: string;
  docPath: string;
  onChange: (nextMarkdown: string) => void;
  onEditorReady?: (editor: Editor | null) => void;
  editable?: boolean;
  placeholder?: string;
  className?: string;
}

export function VisualEditor({
  markdown,
  docPath,
  onChange,
  onEditorReady,
  editable = true,
  placeholder = 'Start typing, or insert a visual Diagram, Table, Image, Callout, or Formula from the toolbar above...',
  className = '',
}: VisualEditorProps) {
  const docPathRef = useRef(docPath);
  docPathRef.current = docPath;

  const lastEmittedRef = useRef<string>(markdown);
  const isUpdatingFromProp = useRef<boolean>(false);

  const editor = useEditor({
    editable,
    extensions: [
      StarterKit.configure({
        codeBlock: false,
      }),
      CustomCodeBlockExtension,
      Underline,
      Highlight,
      Link.configure({
        openOnClick: !editable,
        HTMLAttributes: {
          class: 'text-indigo-600 underline decoration-indigo-300 hover:decoration-indigo-600 cursor-pointer',
        },
      }),
      Placeholder.configure({ placeholder }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      TaskList,
      TaskItem.configure({ nested: true }),
      MermaidExtension,
      MathExtension,
      ResizableImageExtension.configure({
        getDocPath: () => docPathRef.current,
      }),
      CalloutExtension,
    ],
    content: markdownToTiptap(markdown),
    onUpdate: ({ editor: ed }) => {
      if (isUpdatingFromProp.current) return;
      const md = tiptapToMarkdown(ed.getJSON());
      lastEmittedRef.current = md;
      onChange(md);
    },
    editorProps: {
      handleDrop: (view, event) => {
        if (!editable) return false;
        const files = event.dataTransfer?.files;
        if (!files || files.length === 0) return false;
        const imageFile = Array.from(files).find((f) => f.type.startsWith('image/'));
        if (!imageFile) return false;

        event.preventDefault();
        uploadImageAsset(imageFile, docPathRef.current)
          .then((res) => {
            const { schema } = view.state;
            const node = schema.nodes.resizableImage.create({
              src: res.markdown_path,
              alt: imageFile.name.replace(/\.[^.]+$/, ''),
              caption: '',
              width: 80,
              align: 'center',
            });
            const tr = view.state.tr.replaceSelectionWith(node);
            view.dispatch(tr);
          })
          .catch((err) => console.error('Drop image upload failed', err));
        return true;
      },
    },
  });

  useEffect(() => {
    onEditorReady?.(editor ?? null);
    return () => {
      onEditorReady?.(null);
    };
  }, [editor, onEditorReady]);

  // Sync external markdown updates (file switch, slide switch, or raw MD edit)
  useEffect(() => {
    if (!editor) return;
    if (markdown === lastEmittedRef.current) return;
    isUpdatingFromProp.current = true;
    lastEmittedRef.current = markdown;
    editor.commands.setContent(markdownToTiptap(markdown), false);
    isUpdatingFromProp.current = false;
  }, [markdown, editor]);

  useEffect(() => {
    if (editor && editor.isEditable !== editable) {
      editor.setEditable(editable);
    }
  }, [editor, editable]);

  return <EditorContent editor={editor} className={className} />;
}
