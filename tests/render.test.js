import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportSize, pressureWidth } from '../src/render.js';

test('export is the picture size', () => { assert.deepEqual(exportSize(4032, 3024), { width: 4032, height: 3024 }); });
test('pencil pressure widens 0.5x to 1.5x', () => {
  assert.equal(pressureWidth(10, 0), 5); assert.equal(pressureWidth(10, 1), 15); assert.equal(pressureWidth(10, 0.5), 10);
});

import { drawShapes } from '../src/render.js';
import { fontCss, FONTS } from '../src/fonts.js';

/** A canvas context that records the line width of every stroke() call. */
function fakeCtx() {
  const log = [];
  const ctx = new Proxy({ log }, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'stroke') return () => log.push({ op: 'stroke', lineWidth: t.lineWidth });
      if (k === 'measureText') return () => ({ width: 10 });
      return () => {};
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  return ctx;
}

test('fonts: six choices, system bold by default, bundled families otherwise', () => {
  assert.deepEqual(FONTS, ['default', 'rounded', 'display', 'classic', 'handwriting', 'condensed']);
  assert.match(fontCss('default', 20), /bold 20px/);
  assert.match(fontCss('handwriting', 20), /20px "Amatic SC"/);
  assert.match(fontCss('rounded', 12), /"Varela Round"/);
});

test('a signature is drawn as thick as 3.5% of its box height', () => {
  const ctx = fakeCtx();
  const sig = { kind: 'signature', style: { color: '#141414', width: 6 }, a: { x: 0, y: 0 }, b: { x: 300, y: 100 },
    strokes: [[{ x: 0, y: 0 }, { x: 0.5, y: 0.5 }, { x: 1, y: 1 }]] };
  drawShapes(ctx, { width: 1080, height: 800 }, [sig]);
  const s = ctx.log.find((e) => e.op === 'stroke');
  assert.ok(s && Math.abs(s.lineWidth - 3.5) < 1e-9, JSON.stringify(ctx.log));
});

test('angled rectangle and turned ellipse draw without errors', () => {
  const ctx = fakeCtx(), st = { color: '#F0313E', width: 6 };
  drawShapes(ctx, { width: 1080, height: 800 }, [
    { kind: 'rotRect', style: st, a: { x: 0, y: 0 }, b: { x: 100, y: 0 }, depth: 40 },
    { kind: 'ellipse', style: st, a: { x: 0, y: 0 }, b: { x: 100, y: 50 }, rotation: 1 },
    { kind: 'text', style: st, at: { x: 10, y: 10 }, text: 'שלום', size: 30, font: 'classic', rotation: 0.5 },
  ]);
  assert.equal(ctx.log.filter((e) => e.op === 'stroke').length, 2);
});
