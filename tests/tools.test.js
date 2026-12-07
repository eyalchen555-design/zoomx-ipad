import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ToolController } from '../src/tools.js';
import { Document, PALETTE, shape } from '../src/model.js';

const P = (x, y) => ({ x, y });
const ctl = (tool) => { const c = new ToolController(new Document()); c.tool = tool; c.style = { color: PALETTE[0], width: 6 }; return c; };

test('pen stroke commits on up, skipping tiny steps', () => {
  const c = ctl('pen'); c.down(P(0, 0)); c.move(P(10, 0)); c.move(P(10.5, 0)); c.up(P(20, 0));
  assert.deepEqual(c.doc.shapes[0].points, [P(0, 0), P(10, 0), P(20, 0)]); assert.equal(c.preview, null);
});
test('pencil pressure is kept per point', () => {
  const c = ctl('pen'); c.down(P(0, 0), 0.2, false, true); c.move(P(10, 0), 0.9); c.up(P(20, 0), 0.5);
  assert.deepEqual(c.doc.shapes[0].pressures, [0.2, 0.9, 0.5]);
});
test('tap with rect adds nothing; tolerance follows zoom', () => {
  const c = ctl('rect'); c.down(P(5, 5)); c.up(P(6, 6)); assert.equal(c.doc.shapes.length, 0);
  const a = ctl('arrow'); a.tapTolerance = 20; a.down(P(0, 0)); a.up(P(10, 5)); assert.equal(a.doc.shapes.length, 0);
});
test('arrow head is at release point', () => {
  const c = ctl('arrow'); c.down(P(0, 0)); c.move(P(50, 50)); c.up(P(100, 0));
  assert.deepEqual([c.doc.shapes[0].kind, c.doc.shapes[0].b], ['arrow', P(100, 0)]);
});
test('step numbers increase per tap', () => {
  const c = ctl('step'); c.down(P(1, 1)); c.up(P(1, 1)); c.down(P(50, 1)); c.up(P(60, 1));
  assert.deepEqual(c.doc.shapes.map((s) => s.number), [1, 2]); assert.deepEqual(c.doc.shapes[1].center, P(60, 1));
});
test('text tap requests text; blank ignored', () => {
  const c = ctl('text'); let asked = null; c.onTextRequested = (p) => { asked = p; };
  c.down(P(30, 40)); c.up(P(30, 40)); assert.deepEqual(asked, P(30, 40));
  c.commitText(P(30, 40), '   '); assert.equal(c.doc.shapes.length, 0);
  c.commitText(P(30, 40), 'שלום'); assert.equal(c.doc.shapes[0].text, 'שלום'); assert.equal(c.doc.shapes[0].size, 30);
});
test('highlight is translucent', () => {
  const c = ctl('highlight'); c.down(P(0, 0)); c.up(P(100, 30)); assert.equal(c.doc.shapes[0].style.color, '#F0313E66');
});
test('cancel drops preview', () => {
  const c = ctl('line'); c.down(P(0, 0)); c.move(P(50, 0)); assert.ok(c.preview); c.cancel(); assert.equal(c.preview, null);
  c.up(P(80, 0)); assert.equal(c.doc.shapes.length, 0);
});
test('eraser removes touched shapes in one undo, sweeping the path', () => {
  const c = ctl('line');
  for (const y of [0, 50, 200]) { c.down(P(0, y)); c.up(P(100, y)); }
  c.down(P(50, -20), 1, true); c.move(P(50, 60), 1, true); c.up(P(50, 60), 1, true);
  assert.equal(c.doc.shapes.length, 1); c.doc.undo(); assert.equal(c.doc.shapes.length, 3);
});
test('changing tool mid-gesture keeps the gesture tool', () => {
  const c = ctl('rect'); c.down(P(0, 0)); c.tool = 'pen'; c.move(P(50, 50)); c.up(P(100, 100));
  assert.equal(c.doc.shapes[0].kind, 'rect');
});

const s = { color: PALETTE[0], width: 6 };
function selectSetup() {
  const c = new ToolController(new Document());
  const a = shape('line', s, { a: P(0, 0), b: P(100, 0) }); const b = shape('rect', s, { a: P(0, -10), b: P(100, 10) });
  c.doc.add(a); c.doc.add(b); c.tool = 'select'; return [c, a, b];
}
test('select: tap picks topmost, empty tap deselects', () => {
  const [c, , b] = selectSetup(); c.down(P(50, 10)); c.up(P(50, 10)); assert.equal(c.selected, b);
  c.down(P(400, 400)); c.up(P(400, 400)); assert.equal(c.selected, null);
});
test('select: drag moves in one undo', () => {
  const [c, , b] = selectSetup(); c.down(P(0, 0)); c.move(P(30, 20)); c.up(P(50, 40));
  const m = c.doc.shapes[1]; assert.deepEqual([m.a, m.b], [P(50, 30), P(150, 50)]); assert.equal(c.selected, m);
  c.doc.undo(); assert.equal(c.doc.shapes[1], b);
});
test('select: copy places offset copy and selects it; delete removes only it', () => {
  const [c] = selectSetup(); c.down(P(50, 10)); c.up(P(50, 10)); c.copySelected();
  const copy = c.doc.shapes[2]; assert.deepEqual([copy.a, copy.b], [P(40, 30), P(140, 50)]); assert.equal(c.selected, copy);
  c.deleteSelected(); assert.equal(c.doc.shapes.length, 2); assert.equal(c.selected, null);
});
