import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GestureRouter } from '../src/gestures.js';

const t = (id, isPen, pressed, wasPressed) => ({ id, isPen, pressed, wasPressed });

test('pencil draws even with a palm already down in pencil-only mode', () => {
  const r = new GestureRouter(); r.penOnly = true;
  assert.deepEqual(r.route([t(1, false, true, false)]), { type: 'navigate' });
  assert.deepEqual(r.route([t(1, false, true, true), t(2, true, true, false)]), { type: 'down', id: 2 });
  assert.deepEqual(r.route([t(1, false, true, true), t(2, true, true, true)]), { type: 'move', id: 2 });
  assert.deepEqual(r.route([t(1, false, true, true), t(2, true, false, true)]), { type: 'up', id: 2 });
});
test('finger draws and a second finger turns it into zoom', () => {
  const r = new GestureRouter();
  assert.deepEqual(r.route([t(1, false, true, false)]), { type: 'down', id: 1 });
  assert.deepEqual(r.route([t(1, false, true, true), t(2, false, true, false)]), { type: 'cancelAndNavigate' });
  assert.deepEqual(r.route([t(1, false, true, true), t(2, false, true, true)]), { type: 'navigate' });
  assert.deepEqual(r.route([t(1, false, false, true), t(2, false, false, true)]), { type: 'none' });
});
test('pencil takes over from a palm that started drawing before pencil-only was on', () => {
  const r = new GestureRouter();
  assert.deepEqual(r.route([t(1, false, true, false)]), { type: 'down', id: 1 });
  assert.deepEqual(r.route([t(1, false, true, true), t(2, true, true, false)]), { type: 'down', id: 2, cancel: true });
  assert.deepEqual(r.route([t(1, false, true, true), t(2, true, true, true)]), { type: 'move', id: 2 });
});
