# MarkStudio

Word and PowerPoint-style visual Markdown editor with interactive builders for Mermaid diagrams, tables, callouts, images, math equations, and slide decks.

## Features

- **Document and Slide Deck Modes** - Switch between a Word-like document sheet, a PowerPoint-like 16:9 slide deck with themes and Present mode, Split MD, and Raw MD.
- **Visual Diagram Studio** - Edit Mermaid flowcharts (with subgraphs, orthogonal ELK layout, and Dark/Light themes), sequence diagrams, and pie charts visually, plus export complete diagrams as high-res 3x PNG or vector SVG.
- **Tables, Callouts, Images, Math, and Code** - Spreadsheet-like table controls, colored callout boxes with hover swatches, drag-and-drop resizable images, KaTeX formula palette, and language-tagged code blocks.
- **Dark UI and Independent Dark Sheet** - Toggle the app UI and the document sheet independently, and export clean multi-page PDFs.
- **Runs Anywhere** - Works both as a static browser app on **GitHub Pages** (any device) and with the optional local Python FastAPI server.

## Deploy to GitHub Pages

1. Push this repository to GitHub (default branch `main`).
2. In your repository on GitHub, open **Settings > Pages**.
3. Under **Build and deployment > Source**, select **GitHub Actions**.
4. The workflow in `.github/workflows/deploy-pages.yml` builds `frontend/dist` and publishes it automatically on every push to `main`.

In Browser Mode (GitHub Pages):
- **Chrome / Edge (Desktop)** - **Open File** and **Open Folder** use the File System Access API to read and save `.md` files directly on your disk.
- **Safari / Firefox / Mobile / Tablet** - **Open File** loads `.md` files from your device, edits persist in `localStorage`, and the **.md** button downloads your updated file anytime.

## Run Locally with Python Server

```bash
./start.sh
```

Then open **http://127.0.0.1:8000**.
