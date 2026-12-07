import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Frame, frame, grips, resizeFrame, resized, rotation, rotRectCorners, keepsProportions, canRotate, textFrame } from '../src/edit.js';
import { hits } from '../src/geometry.js';
import { shape, translated } from '../src/model.js';

const P = (x, y) => ({ x, y });
const s = { color: '#F0313E', width: 6 };
const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a.x - b.x) < eps && Math.abs(a.y - b.y) < eps, `${JSON.stringify(a)} != ${JSON.stringify(b)}`);
const close = (a, b, eps = 0.001) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('angled rectangle corners and hit', () => {
  const r = shape('rotRect', s, { a: P(0, 0), b: P(100, 0), depth: -40 });
  near(P(100, -40), rotRectCorners(r)[2]);
  assert.ok(hits(r, P(50, -40), 2));
  assert.ok(!hits(r, P(50, -20), 2));
});

test('turning snaps to square angles', () => {
  const c = P(0, 0), a47 = (47 * Math.PI) / 180, a30 = (30 * Math.PI) / 180;
  close(rotation(c, P(10, 0), P(Math.cos(a47) * 10, Math.sin(a47) * 10), 0), Math.PI / 4, 0.0001);
  close(rotation(c, P(10, 0), P(Math.cos(a30) * 10, Math.sin(a30) * 10), 0), a30, 0.0001);
});

test('turned text and ellipse are hit where they are drawn', () => {
  const t = shape('text', s, { at: P(100, 100), text: 'hello', size: 30, font: 'default', rotation: Math.PI / 2 });
  assert.ok(hits(t, P(110, 170), 1));
  assert.ok(!hits(t, P(170, 90), 1));
  const e = shape('ellipse', s, { a: P(0, 40), b: P(200, 60), rotation: Math.PI / 2 });
  assert.ok(hits(e, P(100, -50), 3));
  assert.ok(!hits(e, P(0, 50), 3));
});

test('Hebrew text frame lies left of its anchor', () => {
  const t = shape('text', s, { at: P(500, 100), text: 'שלום', size: 30, font: 'default', rotation: 0 });
  assert.ok(textFrame(t, 1080).c.x < 500);
  assert.ok(hits(t, P(470, 90), 1));
  assert.ok(!hits(t, P(530, 90), 1));
});

test('placed signature moves, resizes evenly and is hit inside', () => {
  const sig = shape('signature', { color: '#141414', width: 6 }, { a: P(0, 0), b: P(300, 100), strokes: [[P(0, 0), P(1, 1)]] });
  assert.ok(hits(sig, P(150, 50), 1));
  assert.deepEqual(translated(sig, 10, 20).a, P(10, 20));
  const f = frame(sig);
  const bigger = resized(sig, f, resizeFrame(f, 2, P(600, 200), keepsProportions(sig), 8));
  near(bigger.a, P(0, 0));
  close(bigger.b.x, 600, 0.01); close(bigger.b.y, 200, 0.01);
  assert.equal(canRotate(sig), false);
});

test('rotated rectangle frame keeps size and turn', () => {
  const r = shape('rotRect', s, { a: P(25, 0), b: P(25, 100), depth: -50 });
  const f = frame(r);
  close(f.angle, Math.PI / 2); close(f.w, 100, 0.01); close(f.h, 50, 0.01);
  near(f.c, P(50, 50));
});

test('grips: corners on the padded frame, turn grip above it, ends for arrows', () => {
  const rect = shape('rect', s, { a: P(100, 100), b: P(200, 150) });
  const g = grips(rect, 1080, 1);
  near(g.corners[0], P(100 - 10 - 3, 100 - 10 - 3));
  near(g.rotate, P(150, 100 - 13 - 34));
  const ar = grips(shape('arrow', s, { a: P(0, 0), b: P(100, 0) }), 1080, 1);
  assert.equal(ar.frame, null); assert.deepEqual(ar.ends, [P(0, 0), P(100, 0)]);
  assert.ok(new Frame(P(0, 0), 10, 10, 0).contains(P(4, 4)));
});
