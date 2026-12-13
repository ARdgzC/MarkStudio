/**
 * High-resolution PNG and standalone SVG export for Mermaid diagrams.
 * Uses explicit background fill, padding, and clean UTF-8 data URIs
 * so all labels, arrows, and subgraphs export completely without clipping.
 */

function prepareStandaloneSvg(rawSvg: string, bgColor: string, padding = 28): {
  svgMarkup: string;
  width: number;
  height: number;
} {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawSvg, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');

  if (!svgEl) {
    throw new Error('Could not parse rendered diagram SVG');
  }

  let vbX = 0;
  let vbY = 0;
  let vbW = 800;
  let vbH = 600;

  const viewBoxAttr = svgEl.getAttribute('viewBox');
  if (viewBoxAttr) {
    const parts = viewBoxAttr
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4 && parts.every((n) => Number.isFinite(n))) {
      [vbX, vbY, vbW, vbH] = parts;
    }
  } else {
    const wAttr = parseFloat(svgEl.getAttribute('width') || '');
    const hAttr = parseFloat(svgEl.getAttribute('height') || '');
    if (Number.isFinite(wAttr) && wAttr > 0) vbW = wAttr;
    if (Number.isFinite(hAttr) && hAttr > 0) vbH = hAttr;
  }

  const outX = vbX - padding;
  const outY = vbY - padding;
  const outW = Math.ceil(vbW + padding * 2);
  const outH = Math.ceil(vbH + padding * 2);

  svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svgEl.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  svgEl.setAttribute('viewBox', `${outX} ${outY} ${outW} ${outH}`);
  svgEl.setAttribute('width', String(outW));
  svgEl.setAttribute('height', String(outH));
  svgEl.style.maxWidth = 'none';
  svgEl.style.backgroundColor = bgColor;

  // Insert a solid background rect as the very first child so viewers and PNGs have crisp contrast
  const bgRect = doc.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bgRect.setAttribute('x', String(outX));
  bgRect.setAttribute('y', String(outY));
  bgRect.setAttribute('width', String(outW));
  bgRect.setAttribute('height', String(outH));
  bgRect.setAttribute('fill', bgColor);
  svgEl.insertBefore(bgRect, svgEl.firstChild);

  const serializer = new XMLSerializer();
  const serialized = serializer.serializeToString(svgEl);
  const svgMarkup = `<?xml version="1.0" encoding="UTF-8"?>\n${serialized}`;

  return { svgMarkup, width: outW, height: outH };
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function svgToPngBlob(rawSvg: string, bgColor: string, scale = 3): Promise<Blob> {
  const { svgMarkup, width, height } = prepareStandaloneSvg(rawSvg, bgColor);

  // Cap canvas dimensions to browser safe limits while keeping high resolution
  const maxDim = 12000;
  const effectiveScale = Math.min(scale, maxDim / Math.max(width, height, 1));

  const encoded = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to rasterize diagram SVG to image'));
    image.src = encoded;
  });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * effectiveScale);
  canvas.height = Math.round(height * effectiveScale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas');
  }

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(effectiveScale, effectiveScale);
  ctx.drawImage(img, 0, 0, width, height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode PNG image'));
    }, 'image/png');
  });
}

export async function svgToPngDataUrl(rawSvg: string, bgColor: string, scale = 2): Promise<string> {
  const blob = await svgToPngBlob(rawSvg, bgColor, scale);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not encode PNG data URL'));
    reader.readAsDataURL(blob);
  });
}

export async function downloadDiagramPng(
  rawSvg: string,
  filenameBase: string,
  bgColor: string,
  scale = 3,
): Promise<void> {
  const blob = await svgToPngBlob(rawSvg, bgColor, scale);
  triggerDownload(blob, `${filenameBase}.png`);
}

export function downloadDiagramSvg(rawSvg: string, filenameBase: string, bgColor: string): void {
  const { svgMarkup } = prepareStandaloneSvg(rawSvg, bgColor);
  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, `${filenameBase}.svg`);
}

export async function copyDiagramPng(rawSvg: string, bgColor: string, scale = 3): Promise<void> {
  const blob = await svgToPngBlob(rawSvg, bgColor, scale);
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    throw new Error('Clipboard image copy is not supported in this browser');
  }
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}
