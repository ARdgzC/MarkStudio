export interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  modified?: number;
  size?: number;
  children?: FileNode[];
}

export interface FileTreeResponse {
  workspace: string;
  tree: FileNode[];
}

export interface FileContentResponse {
  path: string;
  name: string;
  content: string;
  modified: number;
}

const STORAGE_KEY = 'markstudio_browser_files_v1';

const DEFAULT_BROWSER_FILES: Record<string, string> = {
  'welcome-guide.md': `# Welcome to MarkStudio

MarkStudio lets you edit **Markdown files** visually like **Word** and **PowerPoint** directly in your browser on any device.

> [!TIP]
> Click **Edit Visually** on any diagram or math formula below, click inside any table to reveal spreadsheet-style row and column tools, or switch to **Split MD** in the top bar to watch clean Markdown update in real time.

## 1. Visual Flowchart (Mermaid)

Double-click this diagram or click **Edit Visually** to add shapes, rename nodes, change direction, or connect arrows without writing Mermaid code:

\`\`\`mermaid
flowchart LR
    A(["Open .md File"])
    B["Edit Visually"]
    C{"Need Slides?"}
    D["Switch to Slides Mode"]
    E(["Export PDF or Save .md"])
    A --> B
    B --> C
    C -->|"Yes"| D
    C -->|"No"| E
    D --> E
\`\`\`

## 2. Spreadsheet-Style Tables

| Element | Traditional Markdown | MarkStudio Visual Editor |
| --- | --- | --- |
| Flowcharts and Pies | Hand-typed Mermaid code | Interactive node, slice, and arrow builder |
| Tables | Manual pipe alignment | Visual grid picker and row/column tools |
| Images | Raw path and HTML tags | Drag-and-drop upload with live resize handle |
| Callouts | Blockquote syntax | Styled cards with hover color swatches |
| Math Equations | Raw LaTeX typing | Clickable symbol palette with live preview |

## 3. Math Equations

$$
x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}
$$

## 4. Action Checklist

- [x] Open local \`.md\` files or folders from your device
- [x] Export diagrams as high-res PNG/SVG or the whole document as PDF
- [ ] Switch to **Slides** mode or click **Present** to try the presentation view
`,
  'product-pitch-deck.md': `# MarkStudio Slide Deck

### PowerPoint-Style Presentations Powered by Plain Markdown

> [!NOTE]
> Every slide is separated by \`---\` in standard Markdown. Click **Present** in the top-right to launch full-screen presentation mode!

---

## Why Visual Markdown?

- Keep your files portable as plain \`.md\` text
- Edit **diagrams**, **charts**, **tables**, and **equations** visually
- Works on desktop, tablet, and GitHub Pages

---

## Architecture Sequence

\`\`\`mermaid
sequenceDiagram
    autonumber
    participant User as Author
    participant Studio as MarkStudio
    participant Output as .md / PDF / PNG
    User->>Studio: Edit Visually in Browser
    Studio->>Output: Save Clean Markdown or Export PDF
\`\`\`

---

## Time Allocation Chart

\`\`\`mermaid
pie showData
    title Weekly Product Focus
    "Product Design" : 30
    "Visual Editor" : 45
    "Testing" : 15
    "Documentation" : 10
\`\`\`
`,
};

// Runtime backend detection ('server' when FastAPI is running, 'browser' on GitHub Pages / static hosting)
let backendMode: 'unknown' | 'server' | 'browser' = 'unknown';

export function isBrowserOnlyMode(): boolean {
  return backendMode === 'browser';
}

async function detectBackendMode(): Promise<'server' | 'browser'> {
  if (backendMode !== 'unknown') return backendMode;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const res = await fetch('/api/health', { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const data = await res.json();
        if (data?.status === 'ok') {
          backendMode = 'server';
          return 'server';
        }
      }
    }
  } catch {
    // No backend available -> static browser mode
  }
  backendMode = 'browser';
  return 'browser';
}

// --- Browser-only storage state ---
interface FSFileHandle {
  kind: 'file';
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<{ write: (data: BlobPart) => Promise<void>; close: () => Promise<void> }>;
}

interface FSDirHandle {
  kind: 'directory';
  name: string;
  entries: () => AsyncIterable<[string, FSFileHandle | FSDirHandle]>;
  getDirectoryHandle: (name: string, opts?: { create?: boolean }) => Promise<FSDirHandle>;
  getFileHandle: (name: string, opts?: { create?: boolean }) => Promise<FSFileHandle>;
  removeEntry: (name: string) => Promise<void>;
}

let activeDirHandle: FSDirHandle | null = null;
let activeBrowserFolderName: string | null = null;
const fileHandles = new Map<string, FSFileHandle>();
const assetObjectUrls = new Map<string, string>();

function loadLocalStore(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, string>;
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore storage parse error
  }
  saveLocalStore(DEFAULT_BROWSER_FILES);
  return { ...DEFAULT_BROWSER_FILES };
}

function saveLocalStore(map: Record<string, string>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

async function scanDirectoryHandle(dir: FSDirHandle, prefix = ''): Promise<FileNode[]> {
  const dirs: FileNode[] = [];
  const files: FileNode[] = [];

  for await (const [name, handle] of dir.entries()) {
    if (name.startsWith('.') || name === 'node_modules' || name === '__pycache__' || name === 'assets') {
      continue;
    }
    const relPath = prefix ? `${prefix}/${name}` : name;
    if (handle.kind === 'directory') {
      const children = await scanDirectoryHandle(handle, relPath);
      dirs.push({ name, path: relPath, type: 'directory', children });
    } else if (/\.(md|markdown)$/i.test(name)) {
      fileHandles.set(relPath, handle);
      files.push({ name, path: relPath, type: 'file' });
    }
  }

  dirs.sort((a, b) => a.name.localeCompare(b.name));
  files.sort((a, b) => a.name.localeCompare(b.name));
  return [...dirs, ...files];
}

function buildTreeFromMap(map: Record<string, string>): FileNode[] {
  const root: FileNode[] = [];
  const sortedPaths = Object.keys(map).sort((a, b) => a.localeCompare(b));

  for (const fullPath of sortedPaths) {
    const parts = fullPath.split('/').filter(Boolean);
    let current = root;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const rel = parts.slice(0, i + 1).join('/');
      const isFile = i === parts.length - 1;
      if (isFile) {
        current.push({ name: part, path: rel, type: 'file' });
      } else {
        let dir = current.find((n) => n.type === 'directory' && n.name === part);
        if (!dir) {
          dir = { name: part, path: rel, type: 'directory', children: [] };
          current.push(dir);
        }
        current = dir.children!;
      }
    }
  }
  return root;
}

async function getNestedDir(root: FSDirHandle, segments: string[], create = false): Promise<FSDirHandle> {
  let cur = root;
  for (const seg of segments) {
    cur = await cur.getDirectoryHandle(seg, { create });
  }
  return cur;
}

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      if (body?.detail) detail = String(body.detail);
    } catch {
      // ignore parse error
    }
    throw new Error(detail || 'Request failed');
  }
  return res.json() as Promise<T>;
}

export async function fetchWorkspace(): Promise<{ workspace: string; default_workspace: string }> {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    return handleJson(await fetch('/api/workspace'));
  }
  const label = activeDirHandle ? `Local Folder: ${activeDirHandle.name}` : 'Browser Workspace (Saved Locally)';
  return { workspace: label, default_workspace: label };
}

export async function setWorkspace(path: string): Promise<{ workspace: string }> {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    return handleJson(
      await fetch('/api/workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path }),
      }),
    );
  }
  throw new Error('Use "Open Folder" to choose a local folder in Browser Mode.');
}

export async function pickFolderDialog(): Promise<{ cancelled: boolean; workspace?: string }> {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    return handleJson(await fetch('/api/pick-folder', { method: 'POST' }));
  }

  const win = window as unknown as { showDirectoryPicker?: (opts?: { mode?: string }) => Promise<FSDirHandle> };
  if (typeof win.showDirectoryPicker === 'function') {
    try {
      const dir = await win.showDirectoryPicker({ mode: 'readwrite' });
      activeDirHandle = dir;
      activeBrowserFolderName = dir.name;
      fileHandles.clear();
      return { cancelled: false, workspace: `Local Folder: ${dir.name}` };
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return { cancelled: true };
      throw err;
    }
  }

  // Universal folder picker fallback for LibreWolf, Firefox, and Safari
  return new Promise((resolve) => {
    const input = document.createElement('input') as HTMLInputElement & { webkitdirectory?: boolean };
    input.type = 'file';
    input.multiple = true;
    input.webkitdirectory = true;
    input.setAttribute('webkitdirectory', '');
    input.setAttribute('directory', '');

    input.onchange = async () => {
      const files = Array.from(input.files || []);
      if (files.length === 0) {
        resolve({ cancelled: true });
        return;
      }

      activeDirHandle = null;
      fileHandles.clear();
      const map: Record<string, string> = {};
      let rootFolderName = 'Selected Folder';

      for (const file of files) {
        const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        const parts = rel.split('/').filter(Boolean);
        if (parts.length > 1) {
          rootFolderName = parts[0];
        }
        const stripped = parts.length > 1 ? parts.slice(1).join('/') : file.name;

        if (/(^|\/)(\.|node_modules|__pycache__)/.test(stripped)) continue;

        if (/\.(md|markdown)$/i.test(file.name)) {
          map[stripped] = await file.text();
        } else if (/\.(png|jpe?g|gif|webp|svg)$/i.test(file.name)) {
          const objUrl = URL.createObjectURL(file);
          assetObjectUrls.set(stripped, objUrl);
          assetObjectUrls.set(`./${stripped}`, objUrl);
          const idx = stripped.lastIndexOf('/assets/');
          if (idx !== -1) {
            assetObjectUrls.set(`.${stripped.slice(idx)}`, objUrl);
          }
        }
      }

      activeBrowserFolderName = rootFolderName;
      saveLocalStore(map);
      resolve({ cancelled: false, workspace: `Local Folder: ${rootFolderName}` });
    };

    input.oncancel = () => resolve({ cancelled: true });
    input.click();
  });
}

export async function pickFileDialog(): Promise<{
  cancelled: boolean;
  workspace?: string;
  path?: string;
}> {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    return handleJson(await fetch('/api/pick-file', { method: 'POST' }));
  }

  const win = window as unknown as {
    showOpenFilePicker?: (opts?: unknown) => Promise<FSFileHandle[]>;
  };

  if (typeof win.showOpenFilePicker === 'function') {
    try {
      const [handle] = await win.showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: 'Markdown files',
            accept: { 'text/markdown': ['.md', '.markdown'], 'text/plain': ['.md', '.markdown'] },
          },
        ],
      });
      if (!handle) return { cancelled: true };
      const file = await handle.getFile();
      const text = await file.text();
      fileHandles.set(handle.name, handle);
      const map = loadLocalStore();
      map[handle.name] = text;
      saveLocalStore(map);
      return {
        cancelled: false,
        workspace: activeDirHandle ? `Local Folder: ${activeDirHandle.name}` : 'Browser Workspace (Saved Locally)',
        path: handle.name,
      };
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return { cancelled: true };
      throw err;
    }
  }

  // Universal fallback for Safari, Firefox, iOS, and Android: native <input type="file">
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.md,.markdown,text/markdown,text/plain';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve({ cancelled: true });
        return;
      }
      const text = await file.text();
      const map = loadLocalStore();
      map[file.name] = text;
      saveLocalStore(map);
      resolve({
        cancelled: false,
        workspace: 'Browser Workspace (Saved Locally)',
        path: file.name,
      });
    };
    input.oncancel = () => resolve({ cancelled: true });
    input.click();
  });
}

export async function fetchFileTree(): Promise<FileTreeResponse> {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    return handleJson(await fetch('/api/files'));
  }

  if (activeDirHandle) {
    fileHandles.clear();
    const tree = await scanDirectoryHandle(activeDirHandle);
    return { workspace: `Local Folder: ${activeDirHandle.name}`, tree };
  }

  const map = loadLocalStore();
  return {
    workspace: activeBrowserFolderName
      ? `Local Folder: ${activeBrowserFolderName}`
      : 'Browser Workspace (Saved Locally)',
    tree: buildTreeFromMap(map),
  };
}

export async function readMarkdownFile(path: string): Promise<FileContentResponse> {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    return handleJson(await fetch(`/api/file?path=${encodeURIComponent(path)}`));
  }

  const handle = fileHandles.get(path);
  if (handle) {
    const file = await handle.getFile();
    const content = await file.text();
    return { path, name: file.name, content, modified: file.lastModified };
  }

  const map = loadLocalStore();
  if (!(path in map)) {
    throw new Error('File not found in browser workspace');
  }
  const name = path.split('/').pop() || path;
  return { path, name, content: map[path], modified: Date.now() };
}

export async function saveMarkdownFile(path: string, content: string): Promise<{ saved: boolean; modified: number }> {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    return handleJson(
      await fetch('/api/file', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path, content }),
      }),
    );
  }

  const handle = fileHandles.get(path);
  if (handle) {
    const writable = await handle.createWritable();
    await writable.write(content);
    await writable.close();
  }

  const map = loadLocalStore();
  map[path] = content;
  saveLocalStore(map);
  return { saved: true, modified: Date.now() };
}

export async function createMarkdownFile(
  path: string,
  content = '',
  isDirectory = false,
): Promise<{ path: string; name?: string; type: string }> {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    return handleJson(
      await fetch('/api/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path, content, is_directory: isDirectory }),
      }),
    );
  }

  let rel = path.trim();
  if (!isDirectory && !/\.(md|markdown)$/i.test(rel)) {
    rel = `${rel}.md`;
  }

  if (activeDirHandle && !isDirectory) {
    const parts = rel.split('/').filter(Boolean);
    const filename = parts.pop()!;
    const parent = await getNestedDir(activeDirHandle, parts, true);
    const fh = await parent.getFileHandle(filename, { create: true });
    const writable = await fh.createWritable();
    await writable.write(content);
    await writable.close();
    fileHandles.set(rel, fh);
    return { path: rel, name: filename, type: 'file' };
  }

  const map = loadLocalStore();
  map[rel] = content;
  saveLocalStore(map);
  return { path: rel, name: rel.split('/').pop(), type: 'file' };
}

export async function deleteMarkdownFile(path: string): Promise<{ deleted: boolean }> {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    return handleJson(await fetch(`/api/file?path=${encodeURIComponent(path)}`, { method: 'DELETE' }));
  }

  if (activeDirHandle) {
    const parts = path.split('/').filter(Boolean);
    const filename = parts.pop();
    if (filename) {
      try {
        const parent = await getNestedDir(activeDirHandle, parts, false);
        await parent.removeEntry(filename);
      } catch {
        // ignore if already removed
      }
    }
    fileHandles.delete(path);
  }

  const map = loadLocalStore();
  delete map[path];
  saveLocalStore(map);
  return { deleted: true };
}

export async function uploadImageAsset(
  file: File,
  docPath: string,
): Promise<{ markdown_path: string; workspace_path: string; url: string }> {
  const mode = await detectBackendMode();
  if (mode === 'server') {
    const form = new FormData();
    form.append('file', file);
    form.append('doc_path', docPath);
    return handleJson(
      await fetch('/api/upload-image', {
        method: 'POST',
        body: form,
      }),
    );
  }

  // In Browser Mode with a real local folder open, save image to ./assets/ in that folder
  if (activeDirHandle) {
    const safeName = `${Date.now().toString(36)}-${file.name.replace(/[^a-zA-Z0-9._-]+/g, '-')}`;
    const docParts = docPath.split('/').filter(Boolean);
    docParts.pop();
    const parentDir = await getNestedDir(activeDirHandle, docParts, true);
    const assetsDir = await parentDir.getDirectoryHandle('assets', { create: true });
    const imgHandle = await assetsDir.getFileHandle(safeName, { create: true });
    const writable = await imgHandle.createWritable();
    await writable.write(file);
    await writable.close();

    const relMd = `./assets/${safeName}`;
    const objUrl = URL.createObjectURL(file);
    assetObjectUrls.set(relMd, objUrl);
    return { markdown_path: relMd, workspace_path: relMd, url: objUrl };
  }

  // Fallback for universal browser mode: embed as data URL so it works offline and in PDFs
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.readAsDataURL(file);
  });
  return { markdown_path: dataUrl, workspace_path: dataUrl, url: dataUrl };
}

export function resolveAssetUrl(src: string, docPath: string): string {
  if (!src) return '';
  if (/^(https?:|data:|blob:|\/api\/)/.test(src)) {
    return src;
  }
  if (backendMode === 'browser') {
    return assetObjectUrls.get(src) || src;
  }
  return `/api/asset?path=${encodeURIComponent(src)}&doc_path=${encodeURIComponent(docPath)}`;
}

export function downloadMarkdownFile(path: string, content: string): void {
  const name = path.split('/').pop() || 'document.md';
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name.endsWith('.md') || name.endsWith('.markdown') ? name : `${name}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
