import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromDrawing, loadSignature, saveSignature } from '../src/signature.js';

const P = (x, y) => ({ x, y });
const close = (a, b, eps = 0.0001) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('drawing is trimmed to its box with a margin', () => {
  const s = fromDrawing([[P(100, 50), P(300, 50)], [P(200, 100)]], '#1D3FBF');
  close(s.aspect, 218 / 68, 0.001);
  close(s.strokes[0][0].x, 9 / 218); close(s.strokes[0][0].y, 9 / 68);
  assert.equal(s.color, '#1D3FBF');
  assert.equal(fromDrawing([], '#141414'), null);
  assert.equal(fromDrawing([[]], '#141414'), null);
});

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

test('a saved signature comes back; garbage reads as none', () => {
  globalThis.localStorage = memoryStorage();
  assert.equal(loadSignature(), null);
  const s = { strokes: [[P(0.1, 0.2), P(0.3, 0.4)], [P(0.5, 0.6)]], aspect: 3.2, color: '#D0202E' };
  saveSignature(s);
  assert.deepEqual(loadSignature(), s);
  localStorage.setItem('zoomx.signature', 'garbage');
  assert.equal(loadSignature(), null);
  localStorage.setItem('zoomx.signature', '{"strokes":[],"aspect":1,"color":"#000"}');
  assert.equal(loadSignature(), null);
});

test('blocked storage: nothing is remembered and nothing throws', () => {
  const boom = () => { throw new Error('SecurityError'); };
  globalThis.localStorage = { getItem: boom, setItem: boom, removeItem: boom };
  assert.equal(loadSignature(), null);
  assert.doesNotThrow(() => saveSignature({ strokes: [[P(0, 0)]], aspect: 1, color: '#141414' }));
  delete globalThis.localStorage;
  assert.equal(loadSignature(), null);
});

test('a very long signature does not overflow', () => {
  const line = Array.from({ length: 300000 }, (_, i) => P(i % 500, (i * 7) % 200));
  const s = fromDrawing([line], '#141414');
  assert.ok(s.aspect > 0 && s.strokes[0].length === 300000);
});
