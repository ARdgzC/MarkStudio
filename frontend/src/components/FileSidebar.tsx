import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderUp,
  Pencil,
  Presentation,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { isBrowserOnlyMode, type FileNode } from '../api';

interface FileSidebarProps {
  workspace: string;
  tree: FileNode[];
  activePath: string;
  onSelectFile: (path: string) => void;
  onCreateDoc: (name: string, kind: 'doc' | 'slides') => Promise<void>;
  onDeleteFile: (path: string) => Promise<void>;
  onChangeWorkspace: (path: string) => Promise<void>;
  onPickFolder: () => Promise<void>;
  onPickFile: () => Promise<void>;
  onRefresh: () => void;
}

export function FileSidebar({
  workspace,
  tree,
  activePath,
  onSelectFile,
  onCreateDoc,
  onDeleteFile,
  onChangeWorkspace,
  onPickFolder,
  onPickFile,
  onRefresh,
}: FileSidebarProps) {
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({});
  const [creatingKind, setCreatingKind] = useState<'doc' | 'slides' | null>(null);
  const [newFileName, setNewFileName] = useState('');
  const [editingWorkspace, setEditingWorkspace] = useState(false);
  const [workspaceDraft, setWorkspaceDraft] = useState(workspace);
  const [wsError, setWsError] = useState('');

  // Reset folders to collapsed whenever the workspace directory changes
  useEffect(() => {
    setExpandedDirs({});
  }, [workspace]);

  const allDirPaths = useMemo(() => {
    const dirs: string[] = [];
    const walk = (nodes: FileNode[]) => {
      for (const n of nodes) {
        if (n.type === 'directory') {
          dirs.push(n.path);
          if (n.children) walk(n.children);
        }
      }
    };
    walk(tree);
    return dirs;
  }, [tree]);

  const anyExpanded = allDirPaths.some((p) => expandedDirs[p]);

  const toggleAllDirs = () => {
    if (anyExpanded) {
      setExpandedDirs({});
    } else {
      const next: Record<string, boolean> = {};
      for (const p of allDirPaths) next[p] = true;
      setExpandedDirs(next);
    }
  };

  const toggleDir = (path: string) => {
    setExpandedDirs((prev) => ({ ...prev, [path]: !prev[path] }));
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creatingKind || !newFileName.trim()) return;
    await onCreateDoc(newFileName.trim(), creatingKind);
    setNewFileName('');
    setCreatingKind(null);
  };

  const handleWorkspaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWsError('');
    try {
      await onChangeWorkspace(workspaceDraft.trim());
      setEditingWorkspace(false);
    } catch (err) {
      setWsError(err instanceof Error ? err.message : 'Invalid folder path');
    }
  };

  const renderNodes = (nodes: FileNode[], depth = 0) =>
    nodes.map((node) => {
      if (node.type === 'directory') {
        const open = expandedDirs[node.path] ?? false;
        return (
          <div key={node.path}>
            <button
              type="button"
              onClick={() => toggleDir(node.path)}
              style={{ paddingLeft: `${depth * 14 + 10}px` }}
              className="w-full flex items-center gap-1.5 py-1.5 pr-2 text-xs font-medium text-slate-600 hover:bg-slate-200/60 rounded-md cursor-pointer"
            >
              {open ? <ChevronDown className="w-3.5 h-3.5 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 shrink-0" />}
              {open ? (
                <FolderOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              ) : (
                <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              )}
              <span className="truncate">{node.name}</span>
            </button>
            {open && node.children && renderNodes(node.children, depth + 1)}
          </div>
        );
      }

      const isActive = node.path === activePath;
      return (
        <div
          key={node.path}
          style={{ paddingLeft: `${depth * 14 + 10}px` }}
          className={`group flex items-center justify-between gap-1 py-1.5 pr-2 rounded-md text-xs cursor-pointer transition-colors ${
            isActive
              ? 'bg-indigo-600 text-white font-medium shadow-xs'
              : 'text-slate-700 hover:bg-slate-200/70'
          }`}
          onClick={() => onSelectFile(node.path)}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <FileText className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-indigo-200' : 'text-slate-400'}`} />
            <span className="truncate">{node.name}</span>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (window.confirm(`Delete "${node.name}"?`)) {
                onDeleteFile(node.path);
              }
            }}
            className={`opacity-0 group-hover:opacity-100 p-0.5 rounded transition-opacity cursor-pointer ${
              isActive ? 'hover:bg-indigo-500 text-indigo-100' : 'hover:bg-rose-100 text-slate-400 hover:text-rose-600'
            }`}
            title="Delete file"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      );
    });

  return (
    <aside className="no-print w-64 shrink-0 border-r border-slate-200 bg-slate-50 flex flex-col h-full select-none">
      {/* Workspace Header */}
      <div className="p-3 border-b border-slate-200 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Workspace Files
          </span>
          <div className="flex items-center gap-1">
            {allDirPaths.length > 0 && (
              <button
                type="button"
                onClick={toggleAllDirs}
                className="p-1 rounded text-slate-500 hover:bg-slate-200 hover:text-slate-800 cursor-pointer"
                title={anyExpanded ? 'Collapse all folders' : 'Expand all folders'}
              >
                {anyExpanded ? (
                  <ChevronsDownUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronsUpDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onRefresh}
              className="p-1 rounded text-slate-500 hover:bg-slate-200 hover:text-slate-800 cursor-pointer"
              title="Refresh files"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onPickFolder}
              className="p-1 rounded text-slate-500 hover:bg-slate-200 hover:text-slate-800 cursor-pointer"
              title="Choose folder with system file picker"
            >
              <FolderOpen className="w-3.5 h-3.5" />
            </button>
            {!isBrowserOnlyMode() && (
              <button
                type="button"
                onClick={() => {
                  setWorkspaceDraft(workspace);
                  setEditingWorkspace((v) => !v);
                  setWsError('');
                }}
                className="p-1 rounded text-slate-500 hover:bg-slate-200 hover:text-slate-800 cursor-pointer"
                title="Type folder path manually"
              >
                <Pencil className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <div className="text-[11px] text-slate-500 truncate font-mono bg-white px-2 py-1 rounded border border-slate-200" title={workspace}>
          {workspace}
        </div>

        {/* Native Open File / Open Folder Buttons */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onPickFile}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
          >
            <FolderUp className="w-3.5 h-3.5" />
            Open File
          </button>
          <button
            type="button"
            onClick={onPickFolder}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:border-indigo-400 hover:text-indigo-700 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-500" />
            Open Folder
          </button>
        </div>

        {editingWorkspace && (
          <form onSubmit={handleWorkspaceSubmit} className="space-y-1.5 pt-1">
            <input
              type="text"
              value={workspaceDraft}
              onChange={(e) => setWorkspaceDraft(e.target.value)}
              placeholder="/path/to/your/markdown/folder"
              className="w-full text-xs px-2 py-1 rounded border border-slate-300 bg-white font-mono focus:outline-none focus:border-indigo-500"
            />
            {wsError && <div className="text-[11px] text-rose-600">{wsError}</div>}
            <div className="flex gap-1">
              <button
                type="submit"
                className="flex-1 text-xs py-1 rounded bg-indigo-600 text-white font-medium hover:bg-indigo-700 cursor-pointer"
              >
                Open Folder
              </button>
              <button
                type="button"
                onClick={() => setEditingWorkspace(false)}
                className="px-2 text-xs py-1 rounded bg-slate-200 text-slate-700 hover:bg-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Quick Create Buttons */}
        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => setCreatingKind('doc')}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:border-indigo-300 hover:text-indigo-700 cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5 text-indigo-600" />
            New Doc
          </button>
          <button
            type="button"
            onClick={() => setCreatingKind('slides')}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:border-indigo-300 hover:text-indigo-700 cursor-pointer"
          >
            <Presentation className="w-3.5 h-3.5 text-indigo-600" />
            New Deck
          </button>
        </div>

        {creatingKind && (
          <form onSubmit={handleCreateSubmit} className="space-y-1.5 pt-1">
            <input
              type="text"
              autoFocus
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
              placeholder={creatingKind === 'slides' ? 'pitch-deck.md' : 'project-notes.md'}
              className="w-full text-xs px-2 py-1.5 rounded border border-indigo-400 bg-white focus:outline-none"
            />
            <div className="flex gap-1">
              <button
                type="submit"
                className="flex-1 text-xs py-1 rounded bg-indigo-600 text-white font-medium hover:bg-indigo-700 cursor-pointer"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => setCreatingKind(null)}
                className="px-2 text-xs py-1 rounded bg-slate-200 text-slate-700 hover:bg-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      {/* File Tree */}
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {tree.length === 0 ? (
          <div className="text-xs text-slate-400 text-center py-8 px-3">
            No Markdown files in this folder yet. Create a new document or slide deck above.
          </div>
        ) : (
          renderNodes(tree)
        )}
      </div>
    </aside>
  );
}
