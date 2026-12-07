import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pixelSize, baseName, overlayPlacement, MAX_SIDE } from '../src/pdfmath.js';

test('A4 is drawn at about 200 dpi', () => { assert.deepEqual(pixelSize(595, 842), { width: 1653, height: 2339 }); });
test('a huge page is capped on its long side', () => {
  const { width, height } = pixelSize(2384, 3370);
  assert.equal(height, MAX_SIDE); assert.equal(width, 1698);
});
test('turned pages: the drawn size follows the turn', () => {
  assert.deepEqual(pixelSize(842, 595), { width: 2339, height: 1653 });
});
test('file names lose folder, extension and bad characters', () => {
  assert.equal(baseName('/storage/Download/contract.pdf'), 'contract');
  assert.equal(baseName('a:b?c.PDF'), 'a_b_c');
  assert.equal(baseName('.pdf'), 'document');
  assert.equal(baseName('חוזה שכירות.pdf'), 'חוזה שכירות');
});

// Where a point (u, v) of the placed picture (u right, v up from its bottom-left, PDF units) lands on the page:
// pdf-lib turns the picture counter-clockwise by `rotate` degrees about (x, y).
function land(pl, u, v) {
  const a = (pl.rotate * Math.PI) / 180, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a));
  return { x: pl.x + u * c - v * s, y: pl.y + u * s + v * c };
}
// The page corner a viewer shows at the top-left / bottom-right of a page turned clockwise by `rotate` (PDF y up).
function visual(rotate, b) {
  const tl = { 0: [b.x, b.y + b.height], 90: [b.x, b.y], 180: [b.x + b.width, b.y], 270: [b.x + b.width, b.y + b.height] }[rotate];
  const br = { 0: [b.x + b.width, b.y], 90: [b.x + b.width, b.y + b.height], 180: [b.x, b.y + b.height], 270: [b.x, b.y] }[rotate];
  return { tl: { x: tl[0], y: tl[1] }, br: { x: br[0], y: br[1] } };
}

for (const r of [0, 90, 180, 270, -90, 450]) {
  test(`overlay lands on the page as it is shown, /Rotate ${r}`, () => {
    const box = { x: 10, y: 20, width: 600, height: 800 }, rr = ((r % 360) + 360) % 360;
    const pl = overlayPlacement(r, box), v = visual(rr, box);
    assert.equal(pl.rotate, rr);
    assert.deepEqual(land(pl, 0, pl.height), v.tl); // the picture's top-left
    assert.deepEqual(land(pl, pl.width, 0), v.br); // its bottom-right
  });
}

import { pageBox } from '../src/pdfmath.js';
test('Windows-style folders are dropped from the name too', () => {
  assert.equal(baseName('C:\\Users\\me\\חוזה.pdf'), 'חוזה');
});
test('page box: an inverted crop box is put right and kept inside the media box', () => {
  const media = { x: 0, y: 0, width: 600, height: 800 };
  assert.deepEqual(pageBox({ x: 500, y: 700, width: -400, height: -600 }, media), { x: 100, y: 100, width: 400, height: 600 });
  assert.deepEqual(pageBox({ x: -50, y: 100, width: 800, height: 800 }, media), { x: 0, y: 100, width: 600, height: 700 });
  assert.deepEqual(pageBox({ x: 10, y: 20, width: 300, height: 400 }, media), { x: 10, y: 20, width: 300, height: 400 });
});
