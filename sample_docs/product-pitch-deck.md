# MarkStudio Slide Deck

### PowerPoint-Style Presentations Powered by Plain Markdown

> [!NOTE]
> Every slide is separated by `---` in standard Markdown. Click **Present** in the top-right to launch full-screen presentation mode!

---

## Why Visual Markdown?

- Keep your files portable as plain `.md` text in Git or any folder
- Edit **diagrams**, **charts**, **tables**, and **equations** visually
- Switch themes (`Clean Light`, `Executive Dark`, `Ocean Gradient`, `Warm Paper`) with one click

---

## Project Architecture Diagram

```mermaid
sequenceDiagram
    User->>MarkStudio: Drag, Click, and Edit Visually
    MarkStudio->>FastAPI: Save .md and Uploaded Images
    FastAPI-->>User: Plain Markdown File on Disk
```

---

## Time Allocation Chart

```mermaid
pie showData
    title Weekly Product Focus
    "Product Design" : 30
    "Visual Editor" : 45
    "Testing" : 15
    "Documentation" : 10
```

---

## Quarterly Roadmap

| Quarter | Milestone | Status |
| --- | --- | --- |
| Q1 | Visual Diagram and Table Builders | Complete |
| Q2 | PowerPoint Slide Stage and Themes | Complete |
| Q3 | Fullscreen Present Mode | Complete |
