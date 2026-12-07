// Sizes, names and placement for PDF pages (plain math, tested with Node). Same numbers as ZoomX Android PdfMath.kt.

/** About 200 dpi; a page is never drawn larger than MAX_SIDE pixels on its long side (iPhone memory). */
export const SCALE = 200 / 72, MAX_SIDE = 2400;

/** The picture size (pixels) a page shown w×h points is drawn at. */
export function pixelSize(w, h) {
  const s = Math.min(SCALE, MAX_SIDE / Math.max(1, w, h));
  return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) };
}

/** The file name without its folder and ".pdf", safe to use in a new file's name. */
export function baseName(name) {
  const base = name.split(/[\\/]/).pop().replace(/\.pdf$/i, '');
  const safe = base.replace(/[\\/:*?"<>|\n\r]/g, '_').trim();
  return (safe || 'document').slice(0, 80);
}

/**
 * pdf-lib drawImage options that lay a picture drawn as the page is shown (turned clockwise by the page's /Rotate)
 * exactly over the page box {x, y, width, height} (PDF units, y up). pdf-lib turns counter-clockwise about (x, y).
 */
export function overlayPlacement(rotate, box) {
  const r = (((rotate % 360) + 360) % 360), { x, y, width: w, height: h } = box;
  switch (r) {
    case 90: return { x: x + w, y, width: h, height: w, rotate: 90 };
    case 180: return { x: x + w, y: y + h, width: w, height: h, rotate: 180 };
    case 270: return { x, y: y + h, width: h, height: w, rotate: 270 };
    default: return { x, y, width: w, height: h, rotate: 0 };
  }
}

/** The box a page is shown in, as pdf.js draws it: the crop box put right (corners in any order) and kept inside the media box. */
export function pageBox(crop, media) {
  const norm = (b) => ({ x0: Math.min(b.x, b.x + b.width), y0: Math.min(b.y, b.y + b.height), x1: Math.max(b.x, b.x + b.width), y1: Math.max(b.y, b.y + b.height) });
  const c = norm(crop), m = norm(media);
  const x0 = Math.max(c.x0, m.x0), y0 = Math.max(c.y0, m.y0), x1 = Math.min(c.x1, m.x1), y1 = Math.min(c.y1, m.y1);
  if (x1 <= x0 || y1 <= y0) return { x: m.x0, y: m.y0, width: m.x1 - m.x0, height: m.y1 - m.y0 }; // no overlap: the media box
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
