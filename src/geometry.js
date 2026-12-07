// Picture <-> screen mapping, arrow heads and hit testing (pure math, tested with Node).
import { frame, rotRectCorners, textFrame } from './edit.js';

export const MAX_ZOOM = 8;

/** Widths are in "1080-wide" pixels and grow with the picture, so a mark looks the same on any picture. */
export const scaledWidth = (width, imageW) => (width * imageW) / 1080;
export const stepRadius = (width) => Math.max(14, width * 3);

export class ViewTransform {
  constructor(scale, offsetX, offsetY) { this.scale = scale; this.offsetX = offsetX; this.offsetY = offsetY; }
  static fit(imageW, imageH, viewW, viewH) {
    const s = Math.min(viewW / imageW, viewH / imageH);
    return new ViewTransform(s, (viewW - imageW * s) / 2, (viewH - imageH * s) / 2);
  }
  toView(p) { return { x: p.x * this.scale + this.offsetX, y: p.y * this.scale + this.offsetY }; }
  toImage(p) { return { x: (p.x - this.offsetX) / this.scale, y: (p.y - this.offsetY) / this.scale }; }
  /** Zooms around [focus] (screen point), between the fitted scale and 8 times it. */
  zoomedBy(factor, focus, minScale) {
    const next = Math.min(Math.max(this.scale * factor, minScale), minScale * MAX_ZOOM);
    const a = this.toImage(focus);
    return new ViewTransform(next, focus.x - a.x * next, focus.y - a.y * next);
  }
  pannedBy(dx, dy) { return new ViewTransform(this.scale, this.offsetX + dx, this.offsetY + dy); }
  /** Moves the view back so at least [margin] screen pixels of the picture stay visible on each axis. */
  clampedTo(imageW, imageH, viewW, viewH, margin) {
    const w = imageW * this.scale, h = imageH * this.scale;
    const clamp = (o, size, view) => Math.min(Math.max(o, Math.min(margin, size) - size), view - Math.min(margin, size));
    return new ViewTransform(this.scale, clamp(this.offsetX, w, viewW), clamp(this.offsetY, h, viewH));
  }
}

/** The arrow head triangle [tip, side1, side2]: 4x the width long (at least 12, at most half the arrow), 25 degrees. */
export function arrowHead(tip, from, width) {
  const dx = tip.x - from.x, dy = tip.y - from.y, len = Math.hypot(dx, dy);
  if (len < 1e-3) return [tip, tip, tip];
  const head = Math.min(Math.max(12, width * 4), len / 2);
  const ux = dx / len, uy = dy / len, half = head * Math.tan((25 * Math.PI) / 180);
  const bx = tip.x - ux * head, by = tip.y - uy * head;
  return [tip, { x: bx - uy * half, y: by + ux * half }, { x: bx + uy * half, y: by - ux * half }];
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function segment(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
  if (len2 === 0) return dist(p, a);
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy });
}
const inside = (p, a, b, r) =>
  p.x >= Math.min(a.x, b.x) - r && p.x <= Math.max(a.x, b.x) + r && p.y >= Math.min(a.y, b.y) - r && p.y <= Math.max(a.y, b.y) + r;
function outline(p, a, b, r) {
  const c = [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }, a];
  return c.slice(1).some((e, i) => segment(p, c[i], e) <= r);
}
function ellipse(p, a, b, r) {
  const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, rx = Math.abs(b.x - a.x) / 2, ry = Math.abs(b.y - a.y) / 2;
  if (rx < 1 || ry < 1) return segment(p, a, b) <= r;
  return Math.abs(Math.hypot((p.x - cx) / rx, (p.y - cy) / ry) - 1) * Math.min(rx, ry) <= r;
}
function polygon(p, c, r) { return [...c, c[0]].slice(1).some((e, i) => segment(p, c[i], e) <= r); }
/** [p] turned back by the ellipse's turn about its center, to test against the upright ellipse. */
function unturned(p, e) {
  if (!e.rotation) return p;
  const c = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }, cs = Math.cos(-e.rotation), sn = Math.sin(-e.rotation);
  return { x: c.x + (p.x - c.x) * cs - (p.y - c.y) * sn, y: c.y + (p.x - c.x) * sn + (p.y - c.y) * cs };
}

/** True when [p] (picture point) is within [radius] of the shape as it is drawn on a picture [imageW] wide. */
export function hits(s, p, radius, imageW = 1080) {
  const width = scaledWidth(s.style.width, imageW), r = radius + width / 2;
  switch (s.kind) {
    case 'stroke': return s.points.length === 1 ? dist(p, s.points[0]) <= r : s.points.slice(1).some((b, i) => segment(p, s.points[i], b) <= r);
    case 'line': case 'arrow': case 'doubleArrow': return segment(p, s.a, s.b) <= r;
    case 'rect': return outline(p, s.a, s.b, r);
    case 'rotRect': return polygon(p, rotRectCorners(s), r);
    case 'ellipse': return ellipse(unturned(p, s), s.a, s.b, r);
    case 'signature': return inside(p, s.a, s.b, radius);
    case 'highlight': case 'blur': return inside(p, s.a, s.b, r);
    case 'step': return dist(p, s.center) <= stepRadius(width) + radius;
    case 'text': return textFrame(s, imageW).contains(p, radius);
    default: return false;
  }
}

/** The shape's box [left, top, right, bottom] in picture coordinates (for the selection frame). */
export function bounds(s, imageW = 1080) {
  const pad = scaledWidth(s.style.width, imageW) / 2;
  const box = (pts, e = pad) => [Math.min(...pts.map((q) => q.x)) - e, Math.min(...pts.map((q) => q.y)) - e,
    Math.max(...pts.map((q) => q.x)) + e, Math.max(...pts.map((q) => q.y)) + e];
  switch (s.kind) {
    case 'stroke': return box(s.points, pad * 1.5);
    case 'highlight': case 'blur': case 'signature': return box([s.a, s.b], 0);
    case 'rotRect': return box(rotRectCorners(s));
    case 'ellipse': return box(frame(s, imageW).corners());
    case 'arrow': case 'doubleArrow': return box([s.a, s.b], pad * 5);
    case 'step': return box([s.center], stepRadius(scaledWidth(s.style.width, imageW)));
    case 'text': return box(textFrame(s, imageW).corners(), 0);
    default: return box([s.a, s.b]);
  }
}

export function inBounds(s, p, imageW = 1080) {
  const f = frame(s, imageW);
  if (f) return f.contains(p, scaledWidth(s.style.width, imageW) / 2);
  const [l, t, r, b] = bounds(s, imageW);
  return p.x >= l && p.x <= r && p.y >= t && p.y <= b;
}
