import { test } from 'node:test';
import assert from 'node:assert/strict';

// A tiny browser stand-in: canvases that record nothing, toBlob that yields a byte.
globalThis.document = {
  createElement: () => ({
    width: 100, height: 140,
    getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }),
    toBlob: (cb) => cb(new Blob([new Uint8Array([1])])),
  }),
};
function fakeOutDoc(log) {
  const page = (i) => ({
    getCropBox: () => ({ x: 0, y: 0, width: 595, height: 842 }), getMediaBox: () => ({ x: 0, y: 0, width: 595, height: 842 }),
    getRotation: () => ({ angle: 0 }),
    drawImage: () => log.push(`draw ${i}`),
  });
  return {
    getPage: (i) => page(i), removePage: (i) => log.push(`remove ${i}`),
    insertPage: (i) => { log.push(`insert ${i}`); return page(i); }, addPage: () => { log.push('add'); return page('new'); },
    embedPng: async () => ({}), embedJpg: async () => ({}), save: async () => new Uint8Array([37]),
  };
}
const fakePdf = { count: 2, bytes: new Uint8Array([1]), renderPage: async () => document.createElement('canvas') };
const red = { color: '#F0313E', width: 6 };
const rect = { kind: 'rect', style: red, a: { x: 1, y: 1 }, b: { x: 50, y: 50 } };
const blur = { kind: 'blur', style: red, a: { x: 1, y: 1 }, b: { x: 50, y: 50 } };

async function setup(load) {
  const log = [];
  globalThis.window = { pdfjsLib: { GlobalWorkerOptions: {} },
    PDFLib: { PDFDocument: { load: load ?? (async () => fakeOutDoc(log)), create: async () => fakeOutDoc(log) }, degrees: (d) => d } };
  const m = await import('../src/pdf.js');
  return { m, log };
}

test('a page with blur is sent as a picture, so the hidden text is gone; other pages keep their text', async () => {
  const { m, log } = await setup();
  const blob = await m.buildPdf(fakePdf, [[rect], [blur]], null);
  assert.equal(blob.rebuilt, false);
  assert.deepEqual(log, ['draw 0', 'remove 1', 'insert 1', 'draw 1']);
});

test('a PDF pdf-lib cannot read for any reason is rebuilt from page pictures', async () => {
  const { m, log } = await setup(async () => { throw new Error('Invalid object ref'); });
  const blob = await m.buildPdf(fakePdf, [[rect], []], null);
  assert.equal(blob.type, 'application/pdf');
  assert.equal(blob.rebuilt, true); // the ready sheet says the copy is made of page pictures
  assert.deepEqual(log, ['add', 'draw new', 'add', 'draw new']);
});

test('closing an opened PDF stops its pdf.js worker', async () => {
  const { m } = await setup();
  let destroyed = 0;
  window.pdfjsLib.getDocument = () => ({ promise: Promise.resolve({ numPages: 2, destroy: async () => { destroyed++; } }) });
  const pdf = await m.openPdf({ name: 'a.pdf', arrayBuffer: async () => new ArrayBuffer(4) });
  await pdf.close();
  assert.equal(destroyed, 1);
});
