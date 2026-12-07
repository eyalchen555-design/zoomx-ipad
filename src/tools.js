// Turns pointer events (in picture coordinates) into shapes. Same rules as ZoomX Android (ToolController.kt).
import { PALETTE, DEFAULT_WIDTH, shape, translated } from './model.js';
import { hits, inBounds, scaledWidth } from './geometry.js';
import { grips, resizeFrame, resized, rotated, rotation, withEndpoint, keepsProportions, depthAt, scaled, GRIP_TOUCH } from './edit.js';

const MIN_STEP = 1.5, MIN_SIZE = 3, COPY_OFFSET = 40, SELECT_RADIUS = 16, MIN_GRIP_SIZE = 8;

export class ToolController {
  style = { color: PALETTE[0], width: DEFAULT_WIDTH };
  /** The typeface of new text. */
  font = 'default';
  imageWidth = 1080;
  /** Picture pixels per CSS pixel at the current zoom, to size the selection grips. */
  dp = 1;
  /** A two-point shape shorter than this (picture pixels) is a tap; set from the zoom by the page. */
  tapTolerance = MIN_SIZE;
  preview = null;
  /** Shapes the eraser is touching now (drawn dimmed, removed on release). */
  erasing = new Set();
  /** The shape picked with the select tool, and the original hidden while it is dragged or edited by a grip. */
  selected = null;
  hidden = null;
  /** The first side [a, b] of an angled rectangle, waiting for the touch that sets its width. */
  pendingSide = null;
  onTextRequested = () => {};
  /** A tap landed on a text to change it; the page asks for the new text and calls editText. */
  onTextEdit = () => {};

  #tool = 'pen';
  #start = null; #gTool = 'pen'; #gStyle = this.style; #erasingNow = false; #points = []; #pressures = [];
  #pen = false; #lastErase = null; #grab = null; #tappedSelected = false; #pendingStyle = this.style;

  constructor(doc) { this.doc = doc; }

  get tool() { return this.#tool; }
  set tool(v) { if (v !== this.#tool) this.cancelPending(); this.#tool = v; }

  down(p, pressure = 1, erase = false, fromPen = pressure !== 1) {
    this.cancel();
    this.#start = p; this.#gTool = this.tool; this.#gStyle = this.style;
    if (this.tool === 'select' && !erase) { this.#selectAt(p); return; }
    this.#erasingNow = erase || this.tool === 'eraser';
    if (this.#erasingNow) { this.#eraseAt(p); return; }
    this.#pen = fromPen;
    if (this.#gTool === 'pen') { this.#points.push(p); this.#pressures.push(pressure); }
    this.#update(p);
  }

  move(p, pressure = 1) {
    const a = this.#start;
    if (!a) return;
    if (this.#gTool === 'select' && !this.#erasingNow) {
      if (this.hidden) this.preview = this.#edited(this.hidden, a, p);
      return;
    }
    if (this.#erasingNow) { this.#eraseAt(p); return; }
    if (this.#gTool === 'pen') {
      const last = this.#points[this.#points.length - 1];
      if (Math.hypot(p.x - last.x, p.y - last.y) < MIN_STEP) return;
      this.#points.push(p); this.#pressures.push(pressure);
    }
    this.#update(p);
  }

  up(p, pressure = 1) {
    const a = this.#start;
    if (!a) return;
    const tol = Math.max(MIN_SIZE, this.tapTolerance), far = Math.hypot(p.x - a.x, p.y - a.y) >= tol;
    if (this.#gTool === 'select' && !this.#erasingNow) {
      const original = this.hidden;
      if (original && far) {
        const moved = this.#edited(original, a, p);
        this.doc.replace(original, moved); this.selected = moved;
      }
      const edit = !far && this.#tappedSelected && !this.#grab && original?.kind === 'text' ? original : null;
      this.cancel();
      if (edit) this.onTextEdit(edit);
      return;
    }
    if (this.#erasingNow) {
      this.#eraseAt(p); this.doc.remove([...this.erasing]);
    } else if (this.#gTool === 'pen') {
      const last = this.#points[this.#points.length - 1];
      if (p.x !== last.x || p.y !== last.y) { this.#points.push(p); this.#pressures.push(pressure); }
      this.doc.add(this.#stroke());
    } else if (this.#gTool === 'step') {
      this.doc.add(shape('step', this.#gStyle, { center: p, number: this.doc.nextStepNumber() }));
    } else if (this.#gTool === 'text') {
      const hit = this.#textAt(p);
      this.cancel();
      if (hit) this.onTextEdit(hit); else this.onTextRequested(p);
      return;
    } else if (this.#gTool === 'rotRect') {
      const side = this.pendingSide;
      if (!side) {
        // The first side is set; the next touch sets the width.
        if (far) { this.pendingSide = [a, p]; this.#pendingStyle = this.#gStyle; }
      } else {
        const d = depthAt(side[0], side[1], p);
        this.pendingSide = null;
        if (Math.abs(d) >= tol) this.doc.add(shape('rotRect', this.#pendingStyle, { a: side[0], b: side[1], depth: d }));
      }
    } else if (far) {
      const s = this.#twoPoint(a, p); if (s) this.doc.add(s);
    }
    this.cancel();
  }

  cancel() {
    this.#start = null; this.erasing = new Set(); this.#erasingNow = false; this.#tappedSelected = false; this.#grab = null;
    this.hidden = null; this.#lastErase = null; this.#points = []; this.#pressures = [];
    // A half-drawn angled rectangle stays on the screen until its width is set.
    this.preview = this.pendingSide ? shape('line', this.#pendingStyle, { a: this.pendingSide[0], b: this.pendingSide[1] }) : null;
  }

  /** Forgets a half-drawn angled rectangle (another tool, undo, clear). */
  cancelPending() {
    if (!this.pendingSide) return;
    this.pendingSide = null;
    if (!this.#start) this.preview = null;
  }

  commitText(at, text, font = this.font) {
    if (text.trim()) this.doc.add(shape('text', this.style, { at, text: text.trim(), size: this.style.width * 5, font, rotation: 0 }));
  }

  /** Changes the words and typeface of old in one undo step; blank text removes it. */
  editText(old, text, font) {
    if (!this.doc.shapes.includes(old)) return;
    if (!text.trim()) { this.doc.remove([old]); if (this.selected === old) this.selected = null; return; }
    if (old.text === text.trim() && (old.font || 'default') === font) return;
    const next = { ...old, text: text.trim(), font };
    this.doc.replace(old, next);
    if (this.selected === old) this.selected = next;
  }

  copySelected() {
    if (!this.selected) return;
    const d = scaledWidth(COPY_OFFSET, this.imageWidth), copy = translated(this.selected, d, d);
    this.doc.add(copy); this.selected = copy;
  }
  /** The selected shape bigger (k > 1) or smaller, as one undo step; false when it cannot change. */
  scaleSelected(k) {
    const s = this.selected, next = s && scaled(s, k, this.imageWidth, scaledWidth(MIN_GRIP_SIZE, this.imageWidth));
    if (!next) return false;
    this.doc.replace(s, next); this.selected = next;
    return true;
  }
  /** True when the selected shape has a box to grow or shrink (not a line or an arrow). */
  get canScaleSelected() { return !!this.selected && !['line', 'arrow', 'doubleArrow'].includes(this.selected.kind); }
  deleteSelected() { if (this.selected) { this.doc.remove([this.selected]); this.selected = null; } }
  deselect() { this.selected = null; }
  /** Selects a shape just added (a signature), to show its grips. */
  selectShape(s) { if (this.doc.shapes.includes(s)) this.selected = s; }
  /** Forgets a selection that undo, redo or clear took off the picture. */
  dropStaleSelection() { if (this.selected && !this.doc.shapes.includes(this.selected)) this.selected = null; }

  /** The selected shape as the held grip (or the drag) makes it, from a to p. */
  #edited(s, a, p) {
    const g = this.#grab;
    if (!g) return translated(s, p.x - a.x, p.y - a.y);
    if (g.type === 'corner') {
      const min = Math.max(scaledWidth(MIN_GRIP_SIZE, this.imageWidth), this.tapTolerance * 2);
      return resized(s, g.frame, resizeFrame(g.frame, g.i, { x: p.x - g.dx, y: p.y - g.dy }, keepsProportions(s), min));
    }
    if (g.type === 'turn') return rotated(s, g.frame.c, rotation(g.frame.c, a, p, g.frame.angle));
    return withEndpoint(s, g.i, p);
  }

  #selectAt(p) {
    if (this.#grabAt(p)) return;
    const r = scaledWidth(SELECT_RADIUS, this.imageWidth) + this.tapTolerance, w = this.imageWidth;
    const s = this.selected;
    const inSelection = !!s && (hits(s, p, r, w) || inBounds(s, p, w));
    if (!inSelection) this.selected = this.doc.shapes.findLast((x) => hits(x, p, r, w)) ?? null;
    this.hidden = this.selected;
    this.#tappedSelected = inSelection;
  }

  /** Takes the selected shape's grip under p (turn, corner or end), if any. */
  #grabAt(p) {
    const s = this.selected;
    if (!s) return false;
    const g = grips(s, this.imageWidth, this.dp), reach = GRIP_TOUCH * this.dp;
    const dist = (q) => Math.hypot(q.x - p.x, q.y - p.y);
    const nearest = (list) => {
      let best = -1;
      list.forEach((q, i) => { if (dist(q) <= reach && (best < 0 || dist(q) < dist(list[best]))) best = i; });
      return best;
    };
    let grab = null;
    if (g.rotate && g.frame && dist(g.rotate) <= reach) grab = { type: 'turn', frame: g.frame };
    else {
      const corner = nearest(g.corners), end = nearest(g.ends);
      if (corner >= 0 && g.frame) {
        const true0 = g.frame.corners()[corner];
        grab = { type: 'corner', i: corner, frame: g.frame, dx: g.corners[corner].x - true0.x, dy: g.corners[corner].y - true0.y };
      } else if (end >= 0) grab = { type: 'end', i: end };
    }
    if (!grab) return false;
    this.#grab = grab; this.hidden = s;
    return true;
  }

  /** The topmost text under p, if any. */
  #textAt(p) {
    const r = scaledWidth(SELECT_RADIUS, this.imageWidth) + this.tapTolerance;
    return this.doc.shapes.findLast((x) => x.kind === 'text' && hits(x, p, r, this.imageWidth)) ?? null;
  }

  #stroke() { return shape('stroke', this.#gStyle, { points: [...this.#points], pressures: this.#pen ? [...this.#pressures] : [] }); }

  #update(p) {
    const t = this.#gTool;
    if (t === 'pen') this.preview = this.#stroke();
    else if (t === 'step') this.preview = shape('step', this.#gStyle, { center: p, number: this.doc.nextStepNumber() });
    else if (t === 'text' || t === 'eraser') this.preview = null;
    else if (t === 'rotRect') {
      const side = this.pendingSide;
      this.preview = side
        ? shape('rotRect', this.#pendingStyle, { a: side[0], b: side[1], depth: depthAt(side[0], side[1], p) })
        : shape('line', this.#gStyle, { a: this.#start, b: p });
    } else this.preview = this.#twoPoint(this.#start, p);
  }

  #twoPoint(a, b) {
    const t = this.#gTool, st = this.#gStyle;
    if (t === 'highlight') return shape('highlight', { ...st, color: st.color.slice(0, 7) + '66' }, { a, b });
    if (t === 'ellipse') return shape('ellipse', st, { a, b, rotation: 0 });
    return ['line', 'arrow', 'doubleArrow', 'rect', 'blur'].includes(t) ? shape(t, st, { a, b }) : null;
  }

  // Sweeps the eraser from the last point to this one, so a fast swipe does not skip shapes.
  #eraseAt(p) {
    const radius = scaledWidth(Math.max(12, this.#gStyle.width * 2), this.imageWidth);
    const from = this.#lastErase ?? p;
    const steps = Math.max(1, Math.floor(Math.hypot(p.x - from.x, p.y - from.y) / (radius / 2)));
    for (let i = 0; i <= steps; i++) {
      const q = { x: from.x + ((p.x - from.x) * i) / steps, y: from.y + ((p.y - from.y) * i) / steps };
      for (const s of this.doc.shapes) if (!this.erasing.has(s) && hits(s, q, radius, this.imageWidth)) this.erasing.add(s);
    }
    this.#lastErase = p;
  }
}
