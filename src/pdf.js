// Opening a PDF (pdf.js draws one page at a time) and writing the marked-up copy (pdf-lib). Both libraries live in
// vendor/ (offline) and are loaded only the first time a PDF is used.
import { pixelSize, overlayPlacement, pageBox } from './pdfmath.js';
import { exportOverlay } from './render.js';

let libs = null;
function script(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.onload = resolve; s.onerror = () => reject(new Error(`could not load ${src}`));
    document.head.appendChild(s);
  });
}

/** Loads pdf.js and pdf-lib once (nothing to do when they are already there). */
export function loadLibs() {
  if (window.pdfjsLib && window.PDFLib) return Promise.resolve();
  libs ??= Promise.all([script('vendor/pdf.min.js'), script('vendor/pdf-lib.min.js')]).then(() => {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  }).catch((e) => { libs = null; throw e; });
  return libs;
}

const isPdfName = (n) => /\.pdf$/i.test(n || '');
export const isPdf = (file) => file.type === 'application/pdf' || isPdfName(file.name);

/**
 * Opens [file]: {count, name, bytes, renderPage(i) → Promise<canvas>, close()}. Throws for a damaged or password-protected
 * file. close() stops the pdf.js worker that holds the file (call it when the PDF is put away).
 * Each page is drawn about 200 dpi on a white background, as it is shown (its /Rotate applied).
 */
export async function openPdf(file) {
  await loadLibs();
  const bytes = new Uint8Array(await file.arrayBuffer());
  // pdf.js hands its copy to the worker, so it gets its own.
  const doc = await window.pdfjsLib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
  async function renderPage(i) {
    const page = await doc.getPage(i + 1);
    const base = page.getViewport({ scale: 1 }), size = pixelSize(base.width, base.height);
    const viewport = page.getViewport({ scale: size.width / base.width });
    const c = document.createElement('canvas');
    c.width = Math.round(viewport.width); c.height = Math.round(viewport.height);
    c.pointWidth = base.width; // the page's shown width in PDF points, for a rebuilt copy
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    page.cleanup();
    return c;
  }
  return { count: doc.numPages, name: file.name || 'document.pdf', bytes, renderPage, close: () => doc.destroy().catch(() => {}) };
}

const pngBytes = (canvas, type = 'image/png', quality) => new Promise((resolve, reject) => canvas.toBlob(async (b) => {
  if (!b) return reject(new Error('export failed'));
  resolve(new Uint8Array(await b.arrayBuffer()));
}, type, quality));

/**
 * The marked-up PDF as a Blob (its `rebuilt` is true when it was made from page pictures). [pages][i] are the shapes of page i; [current] = {index, picture} reuses the page on the
 * screen. The original pages are kept and the drawing is laid over each drawn page as a transparent picture, except a
 * page with blur: it becomes a picture, so the text under the blur is really gone. A PDF pdf-lib cannot read or change
 * (encrypted for editing, damaged) is rebuilt from the page pictures instead.
 */
export async function buildPdf(pdf, pages, current) {
  await loadLibs();
  const { PDFDocument, degrees } = window.PDFLib;
  const picture = async (i) => (current && current.index === i ? current.picture : pdf.renderPage(i));
  const release = (i, c) => { if (c && !(current && current.index === i)) c.width = c.height = 0; };

  // The page and its drawing as one JPEG, and the page's shown size in points.
  async function flattened(out, i) {
    let pic, overlay, c;
    try {
      pic = await picture(i); overlay = exportOverlay(pic, pages[i]);
      c = document.createElement('canvas'); c.width = pic.width; c.height = pic.height;
      const ctx = c.getContext('2d'); ctx.drawImage(pic, 0, 0); ctx.drawImage(overlay, 0, 0);
      const img = await out.embedJpg(await pngBytes(c, 'image/jpeg', 0.92));
      const w = pic.pointWidth ?? (pic.width * 72) / 200;
      return { img, w, h: (w * pic.height) / pic.width };
    } finally {
      if (overlay) overlay.width = overlay.height = 0;
      if (c) c.width = c.height = 0;
      release(i, pic);
    }
  }

  let out = null;
  try { out = await PDFDocument.load(pdf.bytes); } catch { /* rebuilt below */ }
  const rebuilt = !out;
  if (out) {
    for (let i = 0; i < pages.length; i++) {
      if (!pages[i].length) continue;
      if (pages[i].some((s) => s.kind === 'blur')) {
        const { img, w, h } = await flattened(out, i);
        out.removePage(i);
        out.insertPage(i, [w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h });
        continue;
      }
      let pic, overlay;
      try {
        pic = await picture(i); overlay = exportOverlay(pic, pages[i]);
        const img = await out.embedPng(await pngBytes(overlay));
        const page = out.getPage(i), pl = overlayPlacement(page.getRotation().angle, pageBox(page.getCropBox(), page.getMediaBox()));
        page.drawImage(img, { ...pl, rotate: degrees(pl.rotate) });
      } finally {
        if (overlay) overlay.width = overlay.height = 0;
        release(i, pic);
      }
    }
  } else {
    out = await PDFDocument.create();
    for (let i = 0; i < pages.length; i++) {
      const { img, w, h } = await flattened(out, i);
      out.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h });
    }
  }
  const blob = new Blob([await out.save()], { type: 'application/pdf' });
  blob.rebuilt = rebuilt; // true: every page is a picture (the file could not be changed as it was)
  return blob;
}
