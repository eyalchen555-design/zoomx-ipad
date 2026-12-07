import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Document, PALETTE, fitPixelBudget, isRtl, translated, shape } from '../src/model.js';

const style = { color: PALETTE[0], width: 6 };
const line = (x) => shape('line', style, { a: { x, y: 0 }, b: { x, y: 10 } });
const step = (n) => shape('step', style, { center: { x: 0, y: 0 }, number: n });

test('add then undo redo', () => {
  const d = new Document(); const a = line(1), b = line(2);
  d.add(a); d.add(b);
  assert.ok(d.undo()); assert.deepEqual(d.shapes, [a]);
  assert.ok(d.redo()); assert.deepEqual(d.shapes, [a, b]);
  assert.ok(!d.redo());
});
test('add after undo drops redo', () => {
  const d = new Document(); d.add(line(1)); d.undo(); d.add(line(2));
  assert.ok(!d.canRedo); assert.equal(d.shapes.length, 1);
});
test('clear is undoable', () => {
  const d = new Document(); d.add(line(1)); d.add(line(2)); d.clear();
  assert.equal(d.shapes.length, 0); d.undo(); assert.equal(d.shapes.length, 2);
});
test('remove is by identity and one undo step', () => {
  const d = new Document(); const a = line(1), twin = line(1), c = line(3);
  [a, twin, c].forEach((s) => d.add(s));
  d.remove([twin]);
  assert.equal(d.shapes.length, 2); assert.equal(d.shapes[0], a); assert.equal(d.shapes[1], c);
  d.undo(); assert.equal(d.shapes.length, 3);
});
test('replace puts the new shape in place of the old', () => {
  const d = new Document(); const a = line(1), b = line(2), n = line(9);
  d.add(a); d.add(b); d.replace(a, n);
  assert.equal(d.shapes[0], n); d.undo(); assert.equal(d.shapes[0], a);
});
test('step numbers follow max and reuse after undo', () => {
  const d = new Document(); assert.equal(d.nextStepNumber(), 1);
  d.add(step(1)); d.add(step(2)); assert.equal(d.nextStepNumber(), 3);
  d.undo(); assert.equal(d.nextStepNumber(), 2); d.clear(); assert.equal(d.nextStepNumber(), 1);
});
test('palette has twelve colors starting red', () => {
  assert.equal(PALETTE.length, 12); assert.equal(PALETTE[0], '#F0313E');
});
test('pixel budget keeps screenshots and shrinks a 48 MP photo', () => {
  assert.deepEqual(fitPixelBudget(1179, 2556), { width: 1179, height: 2556 });
  const r = fitPixelBudget(8064, 6048);
  assert.ok(r.width * r.height <= 16_000_000);
  assert.ok(Math.abs(r.width / r.height - 8064 / 6048) < 0.005);
});
test('isRtl follows the first strong character', () => {
  assert.equal(isRtl('שלום abc'), true); assert.equal(isRtl('abc שלום'), false); assert.equal(isRtl('123'), false);
});
test('translated moves every point', () => {
  const st = shape('stroke', style, { points: [{ x: 0, y: 0 }, { x: 1, y: 1 }], pressures: [0.5, 0.6] });
  assert.deepEqual(translated(st, 5, 7).points, [{ x: 5, y: 7 }, { x: 6, y: 8 }]);
  assert.deepEqual(translated(step(3), 5, 7).center, { x: 5, y: 7 });
});
