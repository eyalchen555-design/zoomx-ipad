import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ViewTransform, scaledWidth, arrowHead, hits } from '../src/geometry.js';
import { shape } from '../src/model.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} != ${b}`);
const s = { color: '#F0313E', width: 6 };

test('fit centers and scales down', () => {
  const t = ViewTransform.fit(2160, 4800, 1080, 1920);
  near(t.scale, 0.4); near(t.offsetX, 108); near(t.offsetY, 0);
});
test('toImage inverts toView', () => {
  const t = new ViewTransform(0.5, 30, -12); const p = t.toImage(t.toView({ x: 321, y: 654 }));
  near(p.x, 321); near(p.y, 654);
});
test('zoom keeps focus fixed and is clamped to 8x', () => {
  const t = ViewTransform.fit(1000, 1000, 500, 500); const f = { x: 100, y: 300 };
  const before = t.toImage(f); const z = t.zoomedBy(2, f, t.scale); const after = z.toImage(f);
  near(before.x, after.x); near(before.y, after.y);
  near(t.zoomedBy(100, f, t.scale).scale, t.scale * 8);
});
test('widths scale with picture width', () => { near(scaledWidth(6, 2160), 12); });
test('arrow head is 4x width, half of a short arrow, at least 12', () => {
  near(arrowHead({ x: 200, y: 0 }, { x: 0, y: 0 }, 10)[1].x, 160);
  near(arrowHead({ x: 20, y: 0 }, { x: 0, y: 0 }, 10)[1].x, 10);
  near(100 - arrowHead({ x: 100, y: 0 }, { x: 0, y: 0 }, 1)[1].x, 12);
});
test('hit test: line near segment, rect outline, filled kinds, steps', () => {
  const l = shape('line', s, { a: { x: 0, y: 0 }, b: { x: 100, y: 0 } });
  assert.ok(hits(l, { x: 50, y: 8 }, 10)); assert.ok(!hits(l, { x: 50, y: 30 }, 10));
  const r = shape('rect', s, { a: { x: 0, y: 0 }, b: { x: 100, y: 100 } });
  assert.ok(hits(r, { x: 2, y: 50 }, 6)); assert.ok(!hits(r, { x: 50, y: 50 }, 6));
  assert.ok(hits(shape('blur', s, { a: { x: 0, y: 0 }, b: { x: 100, y: 40 } }), { x: 50, y: 20 }, 4));
  assert.ok(hits(shape('step', s, { center: { x: 10, y: 10 }, number: 1 }), { x: 14, y: 12 }, 2));
});
test('text on a large picture is hit where it is drawn', () => {
  const t = shape('text', s, { at: { x: 0, y: 100 }, text: 'hello', size: 30 });
  assert.ok(hits(t, { x: 300, y: 80 }, 4, 4320)); assert.ok(!hits(t, { x: 300, y: 80 }, 4, 1080));
});
test('pan keeps part of the picture on the screen', () => {
  near(new ViewTransform(1, -5000, 0).clampedTo(1000, 1000, 400, 800, 80).offsetX, -920);
  near(new ViewTransform(1, 5000, 0).clampedTo(1000, 1000, 400, 800, 80).offsetX, 320);
  near(new ViewTransform(1, 0, -9000).clampedTo(1000, 1000, 400, 800, 80).offsetY, -920);
  near(new ViewTransform(1, 10, 20).clampedTo(1000, 1000, 400, 800, 80).offsetX, 10);
});
