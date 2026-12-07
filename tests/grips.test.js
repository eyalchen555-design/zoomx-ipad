import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ToolController } from '../src/tools.js';
import { Document, PALETTE, shape } from '../src/model.js';
import { frame, grips, endpoints } from '../src/edit.js';

const P = (x, y) => ({ x, y });
const s = { color: PALETTE[0], width: 6 };
const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a.x - b.x) < eps && Math.abs(a.y - b.y) < eps, `${JSON.stringify(a)} != ${JSON.stringify(b)}`);
const close = (a, b, eps = 0.001) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const ctl = () => { const c = new ToolController(new Document()); c.style = s; return c; };

function selected(sh) {
  const c = ctl(); c.doc.add(sh); c.tool = 'select';
  const p = sh.kind === 'rect' ? sh.a : sh.kind === 'text' ? frame(sh).c : endpoints(sh)[0];
  c.down(p); c.up(p);
  assert.equal(c.selected, sh);
  return c;
}

test('angled rectangle takes a side then a width', () => {
  const c = ctl(); c.tool = 'rotRect';
  c.down(P(0, 0)); c.move(P(50, 0)); c.up(P(100, 0));
  assert.deepEqual(c.pendingSide, [P(0, 0), P(100, 0)]);
  assert.equal(c.doc.shapes.length, 0);
  assert.equal(c.preview.kind, 'line');
  c.down(P(30, 20)); c.move(P(30, 30));
  close(c.preview.depth, 30, 0.01);
  c.up(P(30, 40));
  assert.deepEqual(c.doc.shapes, [shape('rotRect', s, { a: P(0, 0), b: P(100, 0), depth: 40 })]);
  assert.equal(c.pendingSide, null);
});

test('changing tool drops a half-drawn angled rectangle', () => {
  const c = ctl(); c.tool = 'rotRect';
  c.down(P(0, 0)); c.up(P(100, 0));
  c.tool = 'pen';
  assert.equal(c.pendingSide, null); assert.equal(c.preview, null);
});

test('dragging a corner grip resizes with the opposite corner fixed; one undo restores it', () => {
  const rect = shape('rect', s, { a: P(100, 100), b: P(200, 150) });
  const c = selected(rect);
  const g = grips(rect, 1080, c.dp).corners[2];
  c.down(g); c.move(P(g.x + 50, g.y + 20)); c.up(P(g.x + 100, g.y + 50));
  const r = c.doc.shapes[0];
  near(P(100, 100), r.a); near(P(300, 200), r.b);
  assert.equal(c.selected, r);
  c.doc.undo();
  assert.equal(c.doc.shapes[0], rect);
});

test('text grows evenly from its corner', () => {
  const t = shape('text', s, { at: P(100, 100), text: 'hello', size: 30, font: 'default', rotation: 0 });
  const c = selected(t), f = frame(t), g = grips(t, 1080, c.dp).corners[2];
  c.down(g); c.up(P(g.x + f.w, g.y + f.h));
  close(c.doc.shapes[0].size, 60, 0.01); assert.equal(c.doc.shapes[0].text, 'hello');
});

test('turning a rectangle makes it angled about its center', () => {
  const rect = shape('rect', s, { a: P(0, 0), b: P(100, 50) });
  const c = selected(rect), g = grips(rect, 1080, c.dp), center = g.frame.c, grip = g.rotate, d = center.y - grip.y;
  c.down(grip); c.move(P(center.x + d / 2, center.y - d / 2)); c.up(P(center.x + d, center.y));
  const r = c.doc.shapes[0]; assert.equal(r.kind, 'rotRect');
  const f = frame(r);
  near(center, f.c); close(f.angle, Math.PI / 2); close(f.w, 100, 0.01); close(f.h, 50, 0.01);
});

test('line ends are dragged on their own', () => {
  const arrow = shape('arrow', s, { a: P(0, 0), b: P(100, 0) });
  const c = selected(arrow);
  c.down(P(100, 0)); c.up(P(100, 80));
  assert.deepEqual(c.doc.shapes, [shape('arrow', s, { a: P(0, 0), b: P(100, 80) })]);
});

test('dragging inside still moves the shape', () => {
  const rect = shape('rect', s, { a: P(0, 0), b: P(200, 200) });
  const c = selected(rect);
  c.down(P(100, 100)); c.up(P(130, 110));
  assert.deepEqual(c.doc.shapes, [shape('rect', s, { a: P(30, 10), b: P(230, 210) })]);
});

test('selectShape picks a shape on the picture only', () => {
  const c = ctl(), a = shape('rect', s, { a: P(0, 0), b: P(9, 9) }); c.doc.add(a);
  c.selectShape(a); assert.equal(c.selected, a);
  c.deselect(); c.selectShape({ ...a }); assert.equal(c.selected, null);
});

test('a step number grows and shrinks by a step, and stops at its smallest circle', async () => {
  const { scaled } = await import('../src/edit.js');
  const n = shape('step', { color: PALETTE[0], width: 10 }, { center: P(100, 100), number: 1 });
  const big = scaled(n, 1.2);
  close(big.style.width, 12); near(big.center, P(100, 100));
  close(scaled(n, 1 / 1.2).style.width, 10 / 1.2);
  // Width 4 draws the smallest circle (radius 14): smaller changes nothing.
  assert.equal(scaled(shape('step', { color: PALETTE[0], width: 4 }, { center: P(0, 0), number: 1 }), 1 / 1.2), null);
  assert.equal(scaled(shape('line', s, { a: P(0, 0), b: P(10, 10) }), 1.2), null);
});
test('scaleSelected is one undo step and keeps the selection', () => {
  const c = ctl(), n = shape('step', s, { center: P(100, 100), number: 1 });
  c.doc.add(n); c.tool = 'select'; c.down(P(100, 100)); c.up(P(100, 100));
  assert.equal(c.selected, n);
  assert.ok(c.scaleSelected(1.2));
  assert.equal(c.doc.shapes[0], c.selected); close(c.selected.style.width, 7.2);
  c.doc.undo(); assert.equal(c.doc.shapes[0], n);
});
test('a small shape gets a frame big enough that its grips stand clear', () => {
  const n = shape('step', s, { center: P(100, 100), number: 1 });
  const g = grips(n, 1080, 1);
  assert.ok(g.shown.w >= 72 && g.shown.h >= 72);
  near(g.shown.c, P(100, 100));
});
