/** Caixa do texto na página PDF, em unidades da página (0,0 no canto). Serve para cortar margem em branco. */

export interface PdfTextItem {
  transform: number[];
  width: number;
  str?: string;
}

export function pdfCropBox(items: readonly PdfTextItem[], pageW: number, pageH: number, pad = 16): { x: number; y: number; w: number; h: number } {
  let minX = pageW, minY = pageH, maxX = 0, maxY = 0, found = false;
  for (const it of items) {
    if (!it.str?.trim()) continue;
    const t = it.transform;
    if (!t || t.length < 6) continue;
    const x = t[4];
    const y = t[5];
    const h = Math.abs(t[3]) || Math.abs(t[0]) * 0.8;
    const w = it.width || 0;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y - h);
    maxX = Math.max(maxX, x + w);
    maxY = Math.max(maxY, y);
    found = true;
  }
  if (!found) return { x: 0, y: 0, w: pageW, h: pageH };
  const x = Math.max(0, minX - pad);
  const y = Math.max(0, minY - pad);
  const w = Math.min(pageW - x, Math.max(32, maxX + pad - x));
  const h = Math.min(pageH - y, Math.max(32, maxY + pad - y));
  return { x, y, w, h };
}
