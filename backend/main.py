from __future__ import annotations

import asyncio
import mimetypes
import os
import re
import shutil
import subprocess
import uuid
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_WORKSPACE = PROJECT_ROOT / "sample_docs"
DEFAULT_WORKSPACE.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="MarkStudio API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Active workspace root (can be changed at runtime via /api/workspace)
state: dict[str, Path] = {"workspace": DEFAULT_WORKSPACE.resolve()}


def get_workspace() -> Path:
    ws = state["workspace"]
    if not ws.exists():
        ws.mkdir(parents=True, exist_ok=True)
    return ws


def safe_resolve(rel_path: str) -> Path:
    ws = get_workspace()
    cleaned = rel_path.lstrip("/\\")
    target = (ws / cleaned).resolve()
    try:
        target.relative_to(ws)
    except ValueError as exc:
        raise HTTPException(status_code=403, detail="Path is outside the active workspace") from exc
    return target


def build_tree(directory: Path, root: Path) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    try:
        entries = sorted(
            directory.iterdir(),
            key=lambda p: (not p.is_dir(), p.name.lower()),
        )
    except PermissionError:
        return items

    for entry in entries:
        if entry.name.startswith(".") or entry.name in {"node_modules", "__pycache__", "assets"}:
            continue
        rel = entry.relative_to(root).as_posix()
        if entry.is_dir():
            children = build_tree(entry, root)
            items.append(
                {
                    "name": entry.name,
                    "path": rel,
                    "type": "directory",
                    "children": children,
                }
            )
        elif entry.suffix.lower() in {".md", ".markdown"}:
            stat = entry.stat()
            items.append(
                {
                    "name": entry.name,
                    "path": rel,
                    "type": "file",
                    "modified": stat.st_mtime,
                    "size": stat.st_size,
                }
            )
    return items


class WorkspaceRequest(BaseModel):
    path: str


class FileSaveRequest(BaseModel):
    path: str
    content: str


class FileCreateRequest(BaseModel):
    path: str
    content: str = ""
    is_directory: bool = False


class FileRenameRequest(BaseModel):
    old_path: str
    new_path: str


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/workspace")
def get_workspace_info() -> dict[str, str]:
    return {
        "workspace": str(get_workspace()),
        "default_workspace": str(DEFAULT_WORKSPACE.resolve()),
    }


@app.post("/api/workspace")
def set_workspace(req: WorkspaceRequest) -> dict[str, str]:
    candidate = Path(req.path).expanduser().resolve()
    if not candidate.exists() or not candidate.is_dir():
        raise HTTPException(status_code=400, detail=f"Directory does not exist: {candidate}")
    state["workspace"] = candidate
    return {"workspace": str(candidate)}


def _open_native_dialog(mode: str, initial_dir: Path) -> str | None:
    """Open a native OS file or folder picker via zenity (GTK) with tkinter fallback."""
    start_str = str(initial_dir) + os.sep
    zenity_bin = shutil.which("zenity")
    if zenity_bin:
        cmd = [zenity_bin, "--file-selection", f"--filename={start_str}"]
        if mode == "folder":
            cmd.extend(["--directory", "--title=Select Markdown Workspace Folder"])
        else:
            cmd.extend(
                [
                    "--title=Open Markdown File",
                    "--file-filter=Markdown files (*.md, *.markdown) | *.md *.markdown *.MD",
                    "--file-filter=All files | *",
                ]
            )
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if proc.returncode == 0 and proc.stdout.strip():
            return proc.stdout.strip()
        return None

    # Fallback to tkinter file dialog
    try:
        import tkinter as tk
        from tkinter import filedialog

        root = tk.Tk()
        root.withdraw()
        root.attributes("-topmost", True)
        if mode == "folder":
            selected = filedialog.askdirectory(
                title="Select Markdown Workspace Folder",
                initialdir=str(initial_dir),
            )
        else:
            selected = filedialog.askopenfilename(
                title="Open Markdown File",
                initialdir=str(initial_dir),
                filetypes=[("Markdown files", "*.md *.markdown"), ("All files", "*.*")],
            )
        root.destroy()
        return selected or None
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Could not open file picker: {exc}") from exc


@app.post("/api/pick-folder")
async def pick_folder() -> dict[str, Any]:
    selected = await asyncio.to_thread(_open_native_dialog, "folder", get_workspace())
    if not selected:
        return {"cancelled": True}
    candidate = Path(selected).expanduser().resolve()
    if not candidate.exists() or not candidate.is_dir():
        raise HTTPException(status_code=400, detail=f"Invalid directory: {candidate}")
    state["workspace"] = candidate
    return {"cancelled": False, "workspace": str(candidate)}


@app.post("/api/pick-file")
async def pick_file() -> dict[str, Any]:
    selected = await asyncio.to_thread(_open_native_dialog, "file", get_workspace())
    if not selected:
        return {"cancelled": True}
    candidate = Path(selected).expanduser().resolve()
    if not candidate.exists() or not candidate.is_file():
        raise HTTPException(status_code=400, detail=f"Invalid file: {candidate}")
    state["workspace"] = candidate.parent
    return {
        "cancelled": False,
        "workspace": str(candidate.parent),
        "path": candidate.name,
    }


@app.get("/api/files")
def list_files() -> dict[str, Any]:
    ws = get_workspace()
    return {
        "workspace": str(ws),
        "tree": build_tree(ws, ws),
    }


@app.get("/api/file")
def read_file(path: str = Query(...)) -> dict[str, Any]:
    target = safe_resolve(path)
    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    content = target.read_text(encoding="utf-8")
    return {
        "path": target.relative_to(get_workspace()).as_posix(),
        "name": target.name,
        "content": content,
        "modified": target.stat().st_mtime,
    }


@app.put("/api/file")
def save_file(req: FileSaveRequest) -> dict[str, Any]:
    target = safe_resolve(req.path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(req.content, encoding="utf-8")
    return {
        "path": target.relative_to(get_workspace()).as_posix(),
        "saved": True,
        "modified": target.stat().st_mtime,
    }


@app.post("/api/file")
def create_file(req: FileCreateRequest) -> dict[str, Any]:
    rel = req.path.strip()
    if not rel:
        raise HTTPException(status_code=400, detail="File path cannot be empty")
    if not req.is_directory and not rel.lower().endswith((".md", ".markdown")):
        rel = f"{rel}.md"
    target = safe_resolve(rel)
    if target.exists():
        raise HTTPException(status_code=409, detail="File or folder already exists")
    if req.is_directory:
        target.mkdir(parents=True, exist_ok=True)
        return {
            "path": target.relative_to(get_workspace()).as_posix(),
            "type": "directory",
        }
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(req.content, encoding="utf-8")
    return {
        "path": target.relative_to(get_workspace()).as_posix(),
        "name": target.name,
        "type": "file",
    }


@app.post("/api/rename")
def rename_file(req: FileRenameRequest) -> dict[str, Any]:
    src = safe_resolve(req.old_path)
    if not src.exists():
        raise HTTPException(status_code=404, detail="Source file not found")
    new_rel = req.new_path.strip()
    if src.is_file() and not new_rel.lower().endswith((".md", ".markdown")):
        new_rel = f"{new_rel}.md"
    dst = safe_resolve(new_rel)
    if dst.exists():
        raise HTTPException(status_code=409, detail="Target already exists")
    dst.parent.mkdir(parents=True, exist_ok=True)
    src.rename(dst)
    return {
        "old_path": req.old_path,
        "new_path": dst.relative_to(get_workspace()).as_posix(),
    }


@app.delete("/api/file")
def delete_file(path: str = Query(...)) -> dict[str, Any]:
    target = safe_resolve(path)
    if not target.exists():
        raise HTTPException(status_code=404, detail="File not found")
    if target.is_dir():
        raise HTTPException(status_code=400, detail="Deleting directories is disabled for safety")
    target.unlink()
    return {"deleted": True, "path": path}


@app.post("/api/upload-image")
async def upload_image(
    file: UploadFile = File(...),
    doc_path: str = Form(default=""),
) -> dict[str, str]:
    ws = get_workspace()
    if doc_path:
        doc_target = safe_resolve(doc_path)
        assets_dir = doc_target.parent / "assets"
    else:
        assets_dir = ws / "assets"
    assets_dir.mkdir(parents=True, exist_ok=True)

    original = file.filename or "image.png"
    ext = Path(original).suffix.lower() or ".png"
    if ext not in {".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"}:
        ext = ".png"
    stem = re.sub(r"[^a-zA-Z0-9_-]+", "-", Path(original).stem).strip("-") or "image"
    filename = f"{stem}-{uuid.uuid4().hex[:6]}{ext}"
    dest = assets_dir / filename

    data = await file.read()
    dest.write_bytes(data)

    rel_from_ws = dest.relative_to(ws).as_posix()
    rel_for_md = f"./assets/{filename}"
    return {
        "markdown_path": rel_for_md,
        "workspace_path": rel_from_ws,
        "url": f"/api/asset?path={rel_from_ws}",
    }


@app.get("/api/asset")
def get_asset(path: str = Query(...), doc_path: str = Query(default="")) -> FileResponse:
    ws = get_workspace()
    if path.startswith("./") or path.startswith("../"):
        base = safe_resolve(doc_path).parent if doc_path else ws
        target = (base / path).resolve()
        try:
            target.relative_to(ws)
        except ValueError as exc:
            raise HTTPException(status_code=403, detail="Asset outside workspace") from exc
    else:
        target = safe_resolve(path)

    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="Asset not found")
    media_type, _ = mimetypes.guess_type(str(target))
    return FileResponse(target, media_type=media_type or "application/octet-stream")


@app.middleware("http")
async def no_cache_html(request: Any, call_next: Any) -> Any:
    response = await call_next(request)
    if request.url.path in {"/", "/index.html", "/favicon.svg"}:
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    return response


# Serve built React app if present
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="static")


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run("main:app", host="127.0.0.1", port=port, reload=True)
