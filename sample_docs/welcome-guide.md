# Welcome to MarkStudio

MarkStudio lets you edit **Markdown files** visually like **Word** and **PowerPoint**; no need to memorize Mermaid diagram syntax, pipe table alignment, or LaTeX boilerplate.

> [!TIP]
> Click **Edit Visually** on any diagram or math formula below, click inside any table to reveal spreadsheet-style row and column tools, or switch to **Split MD** in the top bar to watch clean Markdown update in real time.

## 1. Visual Flowchart (Mermaid)

Double-click this diagram or click **Edit Visually** to add shapes, rename nodes, change direction, or connect arrows without writing Mermaid code:

```mermaid
flowchart LR
    A(["Open .md File"])
    B["Edit Visually"]
    C{"Need Slides?"}
    D["Switch to Slides Mode"]
    E(["Save Clean Markdown"])
    A --> B
    B --> C
    C -->|Yes| D
    C -->|No| E
    D --> E
```

## 2. Spreadsheet-Style Tables

Click any cell below to add rows, add columns, toggle headers, or edit values directly:

| Element | Traditional Markdown | MarkStudio Visual Editor |
| --- | --- | --- |
| Flowcharts and Pies | Hand-typed Mermaid code | Interactive node, slice, and arrow builder |
| Tables | Manual pipe alignment | Visual grid picker and row/column tools |
| Images | Raw path and HTML tags | Drag-and-drop upload with live resize handle |
| Callouts | Blockquote syntax | Styled cards with visual type picker |
| Math Equations | Raw LaTeX typing | Clickable symbol palette with live preview |

## 3. Math Equations

Click **Edit Formula** to insert fractions, roots, integrals, matrices, and Greek letters visually:

$$
x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}
$$

## 4. Action Checklist

- [x] Open local `.md` files from any folder on your computer
- [x] Edit graphical Markdown elements visually
- [ ] Switch to **Slides** mode or click **Present** to try the presentation view

## 5. Code Blocks

```python
def greet(name: str) -> str:
    return f"Hello from MarkStudio, {name}!"
```
