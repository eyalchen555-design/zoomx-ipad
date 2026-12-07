import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ToolController } from '../src/tools.js';
import { Document, PALETTE, shape } from '../src/model.js';

const P = (x, y) => ({ x, y });
const s = { color: PALETTE[0], width: 6 };
function setup() {
  const c = new ToolController(new Document()); c.style = s;
  const t = shape('text', s, { at: P(100, 100), text: 'hello', size: 30, font: 'default', rotation: 0 });
  c.doc.add(t); return [c, t];
}

test('new text uses the chosen font', () => {
  const c = new ToolController(new Document()); c.font = 'handwriting';
  c.commitText(P(0, 0), ' hi ');
  assert.equal(c.doc.shapes[0].font, 'handwriting'); assert.equal(c.doc.shapes[0].text, 'hi');
});

test('text tool tap on a text edits it instead of adding', () => {
  const [c, t] = setup(); let edited = null, requested = null;
  c.onTextEdit = (x) => { edited = x; }; c.onTextRequested = (p) => { requested = p; };
  c.tool = 'text';
  c.down(P(105, 90)); c.up(P(105, 90));
  assert.equal(edited, t); assert.equal(requested, null);
  c.down(P(800, 800)); c.up(P(800, 800));
  assert.deepEqual(requested, P(800, 800));
});

test('second tap on a selected text edits it but a drag moves it', () => {
  const [c, t] = setup(); let edited = null;
  c.onTextEdit = (x) => { edited = x; };
  c.tool = 'select';
  c.down(P(105, 90)); c.up(P(105, 90));
  assert.equal(c.selected, t); assert.equal(edited, null);
  c.down(P(105, 90)); c.move(P(140, 90)); c.up(P(155, 90));
  assert.equal(edited, null);
  const moved = c.selected;
  assert.deepEqual(moved.at, P(150, 100));
  c.down(P(155, 90)); c.up(P(155, 90));
  assert.equal(edited, moved);
});

test('edit changes words and font in one undo and keeps selection', () => {
  const [c, t] = setup(); c.tool = 'select';
  c.down(P(105, 90)); c.up(P(105, 90));
  c.editText(t, 'world', 'classic');
  const now = c.doc.shapes[0];
  assert.equal(now.text, 'world'); assert.equal(now.font, 'classic'); assert.deepEqual(now.at, t.at);
  assert.equal(c.selected, now);
  c.doc.undo(); assert.equal(c.doc.shapes[0], t);
});

test('an unchanged edit adds no undo step', () => {
  const [c, t] = setup(); const v = c.doc.version;
  c.editText(t, 'hello', 'default'); assert.equal(c.doc.version, v);
});

test('editing to blank removes the text', () => {
  const [c, t] = setup(); c.editText(t, '   ', 'default'); assert.equal(c.doc.shapes.length, 0);
});
