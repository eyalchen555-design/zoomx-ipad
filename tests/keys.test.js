import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keyAction, SHEET, TOOL_HINTS } from '../src/keys.js';
import { t } from '../src/i18n.js';

const k = (code, mods = {}) => keyAction({ code, ...mods });

test('one-letter tool keys match Windows', () => {
  assert.deepEqual(k('KeyF'), { type: 'tool', tool: 'pen' });
  assert.deepEqual(k('KeyU'), { type: 'tool', tool: 'highlight' });
  assert.deepEqual(k('KeyQ'), { type: 'tool', tool: 'rect' });
  assert.deepEqual(k('KeyV'), { type: 'tool', tool: 'arrow' });
  assert.deepEqual(k('KeyT'), { type: 'tool', tool: 'text' });
  assert.deepEqual(k('KeyX', { shiftKey: true }), { type: 'tool', tool: 'blur' });
});
test('Ctrl and Cmd shortcuts', () => {
  for (const m of [{ ctrlKey: true }, { metaKey: true }]) {
    assert.deepEqual(k('KeyZ', m), { type: 'undo' });
    assert.deepEqual(k('KeyZ', { ...m, shiftKey: true }), { type: 'redo' });
    assert.deepEqual(k('KeyY', m), { type: 'redo' });
    assert.deepEqual(k('KeyQ', m), { type: 'tool', tool: 'select' });
    assert.deepEqual(k('KeyE', m), { type: 'tool', tool: 'eraser' });
    assert.deepEqual(k('KeyS', m), { type: 'send' });
  }
  assert.deepEqual(k('KeyW', { ctrlKey: true }), { type: 'board', kind: 'white' });
  assert.equal(k('KeyW', { metaKey: true }), null, 'Cmd+W is left to the iPad');
  assert.equal(k('KeyA', { metaKey: true }), null);
});
test('color keys, with Shift for the highlighter and Alt for the extra six', () => {
  assert.deepEqual(k('KeyR'), { type: 'color', index: 0, marker: false });
  assert.deepEqual(k('KeyP', { shiftKey: true }), { type: 'color', index: 5, marker: true });
  assert.deepEqual(k('KeyW', { altKey: true }), { type: 'color', index: 6, marker: false });
  assert.deepEqual(k('KeyG', { altKey: true }), { type: 'color', index: 11, marker: false });
  assert.equal(k('KeyF', { altKey: true }), null);
});
test('other keys', () => {
  assert.deepEqual(k('KeyE'), { type: 'clear' });
  assert.deepEqual(k('KeyE', { shiftKey: true }), { type: 'tool', tool: 'eraser' });
  assert.deepEqual(k('KeyW'), { type: 'board', kind: 'white' });
  assert.deepEqual(k('KeyK'), { type: 'board', kind: 'black' });
  assert.deepEqual(k('KeyH'), { type: 'bars' });
  assert.deepEqual(k('ArrowUp'), { type: 'width', by: 2 });
  assert.deepEqual(k('Escape'), { type: 'escape' });
  assert.equal(k('KeyL'), null);
  assert.equal(k('Digit1'), null);
});
test('every sheet row and tool has a text', () => {
  for (const [title, rows] of SHEET) {
    assert.ok(t[title], title);
    for (const [, label] of rows) assert.ok(t[label], label);
  }
  for (const tool of Object.keys(TOOL_HINTS)) assert.ok(t[tool], tool);
});
test('+ and - make the selected shape bigger or smaller', () => {
  assert.deepEqual(k('Equal'), { type: 'scale', k: 1.2 });
  assert.deepEqual(k('Equal', { shiftKey: true }), { type: 'scale', k: 1.2 });
  assert.equal(k('Minus').type, 'scale');
  assert.ok(k('Minus').k < 1);
});
