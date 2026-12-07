// Resizing and turning a selected shape with its grips (port of ZoomX Android ShapeEdit.kt). Pure math, tested with Node.
import { scaledWidth, stepRadius } from './geometry.js';
import { isRtl } from './model.js';

/** The dashed frame stands this far (CSS px) outside the shape; the turn grip this far above it; a touch this near takes a grip. */
export const PAD = 10, ROTATE = 34, GRIP_TOUCH = 24;
/** A small shape (a step number, a short text) gets a frame at least this big (CSS px), so its grips stand clear of it. */
export const MIN_SHOWN = 72;
const EPS = 0.5, SNAP = (4 * Math.PI) / 180;

/** A box of size w×h centered on c and turned by angle (radians) about it, in picture pixels. */
export class Frame {
  constructor(c, w, h, angle = 0) { this.c = c; this.w = w; this.h = h; this.angle = angle; this.cs = Math.cos(angle); this.sn = Math.sin(angle); }
  toWorld(lx, ly) { return { x: this.c.x + lx * this.cs - ly * this.sn, y: this.c.y + lx * this.sn + ly * this.cs }; }
  toLocal(p) { const dx = p.x - this.c.x, dy = p.y - this.c.y; return { x: dx * this.cs + dy * this.sn, y: -dx * this.sn + dy * this.cs }; }
  contains(p, margin = 0) { const l = this.toLocal(p); return Math.abs(l.x) <= this.w / 2 + margin && Math.abs(l.y) <= this.h / 2 + margin; }
  /** Top-left, top-right, bottom-right, bottom-left, in the frame's own turn. */
  corners() { const w = this.w / 2, h = this.h / 2; return [this.toWorld(-w, -h), this.toWorld(w, -h), this.toWorld(w, h), this.toWorld(-w, h)]; }
  expanded(d) { return new Frame(this.c, this.w + 2 * d, this.h + 2 * d, this.angle); }
}

/** How wide a text is drawn. The page sets the real measure (its fonts); tests use the estimate. */
export const textMeasure = { width: (text, font, size) => size * 0.6 * text.length };

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
function box(pts) {
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return new Frame({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, x1 - x0, y1 - y0);
}
function normal(a, b) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  return len < 1e-6 ? [0, 0] : [-(b.y - a.y) / len, (b.x - a.x) / len];
}

/** The shape's own box (no padding); null for a line or arrow, which is edited by its ends. */
export function frame(s, imageW = 1080) {
  switch (s.kind) {
    case 'line': case 'arrow': case 'doubleArrow': return null;
    case 'stroke': return box(s.points);
    case 'rect': case 'highlight': case 'blur': case 'signature': return box([s.a, s.b]);
    case 'rotRect': {
      const [nx, ny] = normal(s.a, s.b), m = mid(s.a, s.b);
      return new Frame({ x: m.x + (nx * s.depth) / 2, y: m.y + (ny * s.depth) / 2 }, Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y),
        Math.abs(s.depth), Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x));
    }
    case 'ellipse': return new Frame(mid(s.a, s.b), Math.abs(s.b.x - s.a.x), Math.abs(s.b.y - s.a.y), s.rotation || 0);
    case 'step': { const r = stepRadius(scaledWidth(s.style.width, imageW)); return new Frame(s.center, 2 * r, 2 * r); }
    case 'text': return textFrame(s, imageW);
    default: return null;
  }
}

export const canRotate = (s) => ['stroke', 'rect', 'rotRect', 'ellipse', 'text'].includes(s.kind);
/** Text, step numbers and signatures grow evenly; other boxes stretch freely. */
export const keepsProportions = (s) => ['text', 'step', 'signature'].includes(s.kind);
export const endpoints = (s) => (['line', 'arrow', 'doubleArrow'].includes(s.kind) ? [s.a, s.b] : null);
export const withEndpoint = (s, i, p) => (endpoints(s) ? (i === 0 ? { ...s, a: p } : { ...s, b: p }) : s);

/** Where the grips are drawn and touched; dp is picture pixels per CSS pixel at the current zoom. */
export function grips(s, imageW, dp) {
  const f = frame(s, imageW);
  if (!f) return { frame: null, shown: null, corners: [], rotate: null, ends: endpoints(s) ?? [] };
  const flat = ['text', 'step', 'highlight', 'blur', 'signature'].includes(s.kind);
  const pad = f.expanded(PAD * dp + (flat ? 0 : scaledWidth(s.style.width, imageW) / 2)), least = MIN_SHOWN * dp;
  const shown = new Frame(pad.c, Math.max(pad.w, least), Math.max(pad.h, least), pad.angle);
  const rotate = canRotate(s) ? shown.toWorld(0, -shown.h / 2 - ROTATE * dp) : null;
  return { frame: f, shown, corners: shown.corners(), rotate, ends: [] };
}

/** The shape k times bigger (k < 1: smaller) about its middle, or null when it cannot change (a line, or already as small as
 * it gets: a step number never draws smaller than its smallest circle). */
export function scaled(s, k, imageW = 1080, min = 1) {
  const f = frame(s, imageW);
  if (!f || (k < 1 && Math.max(f.w, f.h) * k < min)) return null;
  const next = resized(s, f, new Frame(f.c, f.w * k, f.h * k, f.angle)), g = frame(next, imageW);
  return Math.abs(g.w - f.w) < EPS && Math.abs(g.h - f.h) < EPS ? null : next;
}

/** The frame after corner i (0 top-left, 1 top-right, 2 bottom-right, 3 bottom-left) is dragged to p. */
export function resizeFrame(f, i, p, keep, min) {
  const sx = i === 1 || i === 2 ? 1 : -1, sy = i >= 2 ? 1 : -1;
  const opp = { x: (-sx * f.w) / 2, y: (-sy * f.h) / 2 }; // the corner that stays put
  const q = f.toLocal(p);
  let w = f.w > EPS ? Math.max(min, (q.x - opp.x) * sx) : f.w;
  let h = f.h > EPS ? Math.max(min, (q.y - opp.y) * sy) : f.h;
  if (keep) {
    const d2 = f.w * f.w + f.h * f.h;
    if (d2 > EPS) {
      const k = Math.max(min / Math.max(f.w, f.h), ((q.x - opp.x) * sx * f.w + (q.y - opp.y) * sy * f.h) / d2);
      w = f.w * k; h = f.h * k;
    }
  }
  return new Frame(f.toWorld(opp.x + (sx * w) / 2, opp.y + (sy * h) / 2), w, h, f.angle);
}

/** The shape stretched from its frame old to next (same turn), in the frame's own axes. */
export function resized(s, old, next) {
  const kx = old.w > EPS ? next.w / old.w : 1, ky = old.h > EPS ? next.h / old.h : 1;
  const m = (p) => { const l = old.toLocal(p); return next.toWorld(l.x * kx, l.y * ky); };
  switch (s.kind) {
    case 'stroke': return { ...s, points: s.points.map(m) };
    case 'rotRect': return { ...s, a: m(s.a), b: m(s.b), depth: s.depth * ky };
    case 'ellipse': {
      const c = m(mid(s.a, s.b)), hw = (Math.abs(s.b.x - s.a.x) / 2) * kx, hh = (Math.abs(s.b.y - s.a.y) / 2) * ky;
      return { ...s, a: { x: c.x - hw, y: c.y - hh }, b: { x: c.x + hw, y: c.y + hh } };
    }
    case 'text': return { ...s, at: m(s.at), size: s.size * kx };
    case 'step': return { ...s, center: m(s.center), style: { ...s.style, width: s.style.width * kx } };
    default: return { ...s, a: m(s.a), b: m(s.b) };
  }
}

/** The shape turned by angle (radians) about c. An upright rectangle becomes an angled one. */
export function rotated(s, c, angle) {
  const cs = Math.cos(angle), sn = Math.sin(angle);
  const r = (p) => ({ x: c.x + (p.x - c.x) * cs - (p.y - c.y) * sn, y: c.y + (p.x - c.x) * sn + (p.y - c.y) * cs });
  switch (s.kind) {
    case 'stroke': return { ...s, points: s.points.map(r) };
    case 'line': case 'arrow': case 'doubleArrow': case 'rotRect': return { ...s, a: r(s.a), b: r(s.b) };
    case 'rect': {
      const x0 = Math.min(s.a.x, s.b.x), y0 = Math.min(s.a.y, s.b.y), x1 = Math.max(s.a.x, s.b.x), y1 = Math.max(s.a.y, s.b.y);
      return { kind: 'rotRect', style: s.style, a: r({ x: x0, y: y0 }), b: r({ x: x1, y: y0 }), depth: y1 - y0 };
    }
    case 'ellipse': {
      const m = mid(s.a, s.b), n = r(m), dx = n.x - m.x, dy = n.y - m.y;
      return { ...s, a: { x: s.a.x + dx, y: s.a.y + dy }, b: { x: s.b.x + dx, y: s.b.y + dy }, rotation: (s.rotation || 0) + angle };
    }
    case 'text': return { ...s, at: r(s.at), rotation: (s.rotation || 0) + angle };
    case 'step': return { ...s, center: r(s.center) };
    default: return s;
  }
}

/** The turn from start to p about c, snapped so the shape lands square (every 45°) when within 4°. */
export function rotation(c, start, p, frameAngle) {
  const delta = Math.atan2(p.y - c.y, p.x - c.x) - Math.atan2(start.y - c.y, start.x - c.x);
  const total = frameAngle + delta, step = Math.PI / 4, snapped = Math.round(total / step) * step;
  return Math.abs(total - snapped) < SNAP ? snapped - frameAngle : delta;
}

/** The corners of an angled rectangle: a, b, b + n·depth, a + n·depth (n = left normal of a→b). */
export function rotRectCorners(r) {
  const [nx, ny] = normal(r.a, r.b);
  return [r.a, r.b, { x: r.b.x + nx * r.depth, y: r.b.y + ny * r.depth }, { x: r.a.x + nx * r.depth, y: r.a.y + ny * r.depth }];
}

/** The signed distance of p from the line a→b, along its left normal. */
export function depthAt(a, b, p) { const [nx, ny] = normal(a, b); return (p.x - a.x) * nx + (p.y - a.y) * ny; }

/** The text's box: from the anchor rightwards (leftwards for Hebrew), ascent to descent, turned about the anchor. */
export function textFrame(t, imageW) {
  const size = scaledWidth(t.size, imageW);
  const w = Math.max(size * 0.5, textMeasure.width(t.text, t.font || 'default', size));
  const lx = isRtl(t.text) ? -w / 2 : w / 2, ly = -0.35 * size, a = t.rotation || 0, cs = Math.cos(a), sn = Math.sin(a);
  return new Frame({ x: t.at.x + lx * cs - ly * sn, y: t.at.y + lx * sn + ly * cs }, w, 1.2 * size, a);
}
