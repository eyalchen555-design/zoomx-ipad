// The shapes of a marked-up picture, and undo/redo. No DOM here (tested with Node).

/** The twelve ZoomX colors (same as Windows and Android). */
export const PALETTE = ['#F0313E', '#22B14C', '#2E5BFF', '#FFD60A', '#FF8A00', '#FF4FB8',
  '#FFFFFF', '#141414', '#8B5CF6', '#14B8A6', '#8B4513', '#6B7280'];
export const DEFAULT_WIDTH = 6, MIN_WIDTH = 2, MAX_WIDTH = 40;

/** A shape: {kind, style: {color, width}, ...its points}. Kinds: stroke, highlight, line, arrow, doubleArrow, rect,
 * rotRect {a, b, depth}, ellipse {a, b, rotation}, step, text {at, text, size, font, rotation}, blur, signature {a, b, strokes}. */
export const shape = (kind, style, props) => ({ kind, style, ...props });

/** The same shape moved by (dx, dy), as a new object. */
export function translated(s, dx, dy) {
  const m = (p) => ({ x: p.x + dx, y: p.y + dy });
  switch (s.kind) {
    case 'stroke': return { ...s, points: s.points.map(m) };
    case 'step': return { ...s, center: m(s.center) };
    case 'text': return { ...s, at: m(s.at) };
    default: return { ...s, a: m(s.a), b: m(s.b) };
  }
}

/** The list of shapes with undo and redo; every change is one undo step. Shapes are compared by identity. */
export class Document {
  #undo = []; #redo = []; #current = [];
  version = 0;
  get shapes() { return this.#current; }
  get canUndo() { return this.#undo.length > 0; }
  get canRedo() { return this.#redo.length > 0; }
  #change(next) { this.#undo.push(this.#current); this.#redo = []; this.#current = next; this.version++; }
  add(s) { this.#change([...this.#current, s]); }
  remove(list) { if (list.length) this.#change(this.#current.filter((s) => !list.includes(s))); }
  replace(old, next) {
    const i = this.#current.indexOf(old);
    if (i < 0) return;
    const copy = [...this.#current]; copy[i] = next; this.#change(copy);
  }
  clear() { if (this.#current.length) this.#change([]); }
  undo() {
    if (!this.#undo.length) return false;
    this.#redo.push(this.#current); this.#current = this.#undo.pop(); this.version++; return true;
  }
  redo() {
    if (!this.#redo.length) return false;
    this.#undo.push(this.#current); this.#current = this.#redo.pop(); this.version++; return true;
  }
  nextStepNumber() { return Math.max(0, ...this.#current.filter((s) => s.kind === 'step').map((s) => s.number)) + 1; }
}

/** Picture size that fits iPhone Safari's canvas limit (16,777,216 pixels), keeping the aspect; never enlarges. */
export function fitPixelBudget(w, h, maxPixels = 16_000_000) {
  if (w * h <= maxPixels) return { width: w, height: h };
  const k = Math.sqrt(maxPixels / (w * h));
  return { width: Math.floor(w * k), height: Math.floor(h * k) };
}

/** True when the first letter is Hebrew or Arabic (the text is drawn right-to-left). */
export function isRtl(text) {
  const m = text.match(/[֐-ࣿיִ-﷿ﹰ-﻿]|[A-Za-zÀ-ɏ]/);
  return !!m && !/[A-Za-zÀ-ɏ]/.test(m[0]);
}
