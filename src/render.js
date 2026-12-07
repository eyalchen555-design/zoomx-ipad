// Draws shapes on a 2D canvas context that is already in picture coordinates. The screen and the exported picture
// use the same code, so what is sent looks exactly like what was drawn.
import { scaledWidth, stepRadius, arrowHead } from './geometry.js';
import { isRtl } from './model.js';
import { rotRectCorners } from './edit.js';
import { fontCss } from './fonts.js';

const BLUR_FACTOR = 12;
/** A signature's line is this part of its box's height, so it looks the same at any size. */
const SIGNATURE_WIDTH = 0.035;
const FONT = '-apple-system, "Segoe UI", Roboto, Arial, sans-serif';

export const exportSize = (w, h) => ({ width: w, height: h });
/** Width of a Pencil segment: half the width at the lightest touch, 1.5x at the hardest. */
export const pressureWidth = (w, p) => w * (0.5 + Math.min(1, Math.max(0, p)));

// The small blurred copy of each blur area, so the screen does not redo it every frame (forgotten with the shape).
const blurCache = new WeakMap();

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/**
 * Draws [shapes] (and the [preview] of the shape being drawn). [dimmed] shapes (under the eraser) are faded;
 * [hidden] (a shape being dragged) is left out while its preview is shown.
 */
export function drawShapes(ctx, picture, shapes, preview = null, dimmed = new Set(), hidden = null) {
  for (const s of shapes) if (s !== hidden || !preview) drawShape(ctx, picture, s, dimmed.has(s) ? 0.3 : 1);
  if (preview) drawShape(ctx, picture, preview, 1, preview.kind === 'blur');
}

function drawShape(ctx, picture, s, alpha, noCache = false) {
  const w = scaledWidth(s.style.width, picture.width);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = ctx.fillStyle = s.style.color;
  ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  switch (s.kind) {
    case 'stroke': stroke(ctx, s, w); break;
    case 'highlight': { const r = rect(s.a, s.b); ctx.fillRect(r.x, r.y, r.w, r.h); break; }
    case 'line': ctx.beginPath(); ctx.moveTo(s.a.x, s.a.y); ctx.lineTo(s.b.x, s.b.y); ctx.stroke(); break;
    case 'arrow': arrow(ctx, s.a, s.b, w, false); break;
    case 'doubleArrow': arrow(ctx, s.a, s.b, w, true); break;
    case 'rect': { const r = rect(s.a, s.b); ctx.strokeRect(r.x, r.y, r.w, r.h); break; }
    case 'rotRect': {
      const c = rotRectCorners(s);
      ctx.beginPath(); ctx.moveTo(c[0].x, c[0].y); for (const q of c.slice(1)) ctx.lineTo(q.x, q.y); ctx.closePath(); ctx.stroke(); break;
    }
    case 'ellipse': {
      const r = rect(s.a, s.b);
      ctx.beginPath(); ctx.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, s.rotation || 0, 0, Math.PI * 2); ctx.stroke(); break;
    }
    case 'signature': signature(ctx, s); break;
    case 'step': step(ctx, s, w); break;
    case 'text': text(ctx, s, picture.width); break;
    case 'blur': blur(ctx, picture, s, noCache); break;
  }
  ctx.restore();
}

function stroke(ctx, s, w) {
  const p = s.points;
  if (p.length === 1) { ctx.beginPath(); ctx.arc(p[0].x, p[0].y, w / 2, 0, Math.PI * 2); ctx.fill(); return; }
  if (s.pressures.length !== p.length) {
    // A finger stroke: smoothed through the midpoints.
    ctx.beginPath(); ctx.moveTo(p[0].x, p[0].y);
    for (let i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(p[i].x, p[i].y, (p[i].x + p[i + 1].x) / 2, (p[i].y + p[i + 1].y) / 2);
    ctx.lineTo(p[p.length - 1].x, p[p.length - 1].y); ctx.stroke(); return;
  }
  for (let i = 1; i < p.length; i++) {
    ctx.lineWidth = pressureWidth(w, (s.pressures[i - 1] + s.pressures[i]) / 2);
    ctx.beginPath(); ctx.moveTo(p[i - 1].x, p[i - 1].y); ctx.lineTo(p[i].x, p[i].y); ctx.stroke();
  }
}

function arrow(ctx, a, b, w, double) {
  const hb = arrowHead(b, a, w), ha = double ? arrowHead(a, b, w) : null;
  const start = ha ? mid(ha[1], ha[2]) : a, end = mid(hb[1], hb[2]);
  ctx.beginPath(); ctx.moveTo(start.x, start.y); ctx.lineTo(end.x, end.y); ctx.stroke();
  triangle(ctx, hb); if (ha) triangle(ctx, ha);
}

function step(ctx, s, w) {
  const r = stepRadius(w), { x, y } = s.center;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = r * 0.16; ctx.stroke();
  ctx.fillStyle = '#FFFFFF'; ctx.font = `bold ${r * 1.15}px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'ltr';
  ctx.fillText(String(s.number), x, y + r * 0.05);
}

function signature(ctx, s) {
  const x0 = Math.min(s.a.x, s.b.x), y0 = Math.min(s.a.y, s.b.y), w = Math.abs(s.b.x - s.a.x), h = Math.abs(s.b.y - s.a.y);
  const at = (p) => ({ x: x0 + p.x * w, y: y0 + p.y * h });
  ctx.lineWidth = Math.max(1, h * SIGNATURE_WIDTH);
  for (const line of s.strokes) {
    if (!line.length) continue;
    const p = line.map(at);
    if (p.length === 1) { ctx.beginPath(); ctx.arc(p[0].x, p[0].y, ctx.lineWidth / 2, 0, Math.PI * 2); ctx.fill(); continue; }
    ctx.beginPath(); ctx.moveTo(p[0].x, p[0].y);
    for (let i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(p[i].x, p[i].y, (p[i].x + p[i + 1].x) / 2, (p[i].y + p[i + 1].y) / 2);
    ctx.lineTo(p[p.length - 1].x, p[p.length - 1].y); ctx.stroke();
  }
}

function text(ctx, t, imageW) {
  const size = scaledWidth(t.size, imageW), rtl = isRtl(t.text);
  if (t.rotation) { ctx.translate(t.at.x, t.at.y); ctx.rotate(t.rotation); ctx.translate(-t.at.x, -t.at.y); }
  ctx.font = fontCss(t.font, size);
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = rtl ? 'right' : 'left';
  ctx.textBaseline = 'alphabetic';
  // A white halo keeps the text readable on any picture.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = size / 7;
  ctx.strokeText(t.text, t.at.x, t.at.y);
  ctx.fillText(t.text, t.at.x, t.at.y);
}

function blur(ctx, picture, b, noCache) {
  const r = rect(b.a, b.b);
  const left = Math.max(0, Math.floor(r.x)), top = Math.max(0, Math.floor(r.y));
  const right = Math.min(picture.width, Math.floor(r.x + r.w)), bottom = Math.min(picture.height, Math.floor(r.y + r.h));
  if (right - left < 2 || bottom - top < 2) return;
  let small = noCache ? null : blurCache.get(b);
  if (!small) {
    // Shrink the area 12 times; stretched back with smoothing it looks blurred (works on every Safari).
    small = makeCanvas(Math.max(1, Math.round((right - left) / BLUR_FACTOR)), Math.max(1, Math.round((bottom - top) / BLUR_FACTOR)));
    small.getContext('2d').drawImage(picture, left, top, right - left, bottom - top, 0, 0, small.width, small.height);
    if (!noCache) blurCache.set(b, small);
  }
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, left, top, right - left, bottom - top);
}

const rect = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) });
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
function triangle(ctx, p) {
  ctx.beginPath(); ctx.moveTo(p[0].x, p[0].y); ctx.lineTo(p[1].x, p[1].y); ctx.lineTo(p[2].x, p[2].y); ctx.closePath(); ctx.fill();
}

/** Only the drawing (transparent elsewhere), the picture's size: laid over a PDF page. Blur areas take the picture's pixels. */
export function exportOverlay(picture, shapes) {
  const c = makeCanvas(picture.width, picture.height);
  drawShapes(c.getContext('2d'), picture, shapes);
  return c;
}

/** The marked-up picture at its full size, as a PNG. The temporary canvas is released afterwards (iPhone memory). */
export function exportBlob(picture, shapes) {
  const { width, height } = exportSize(picture.width, picture.height);
  const c = makeCanvas(width, height), ctx = c.getContext('2d');
  ctx.drawImage(picture, 0, 0);
  drawShapes(ctx, picture, shapes);
  return new Promise((resolve, reject) => c.toBlob((blob) => {
    c.width = c.height = 0;
    blob ? resolve(blob) : reject(new Error('export failed'));
  }, 'image/png'));
}
