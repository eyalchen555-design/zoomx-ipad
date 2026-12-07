// The page: start screen, editor, pointer handling, send. Logic lives in the tested modules.
import { Document, PALETTE, DEFAULT_WIDTH, MIN_WIDTH, MAX_WIDTH, fitPixelBudget, shape } from './model.js';
import { ViewTransform, scaledWidth } from './geometry.js';
import { grips, textMeasure } from './edit.js';
import { FONTS, fontCss, loadFont } from './fonts.js';
import { fromDrawing, loadSignature, saveSignature } from './signature.js';
import { isPdf, openPdf, buildPdf } from './pdf.js';
import { baseName } from './pdfmath.js';
import { ToolController } from './tools.js';
import { GestureRouter } from './gestures.js';
import { drawShapes, exportBlob } from './render.js';
import { icon } from './icons.js';
import { t, isHebrew } from './i18n.js';
import { keyAction, TOOL_HINTS, SHEET } from './keys.js';

export const VERSION = '1.1';
const $ = (id) => document.getElementById(id);
const TOOLS = ['select', 'pen', 'highlight', 'line', 'arrow', 'doubleArrow', 'rect', 'rotRect', 'ellipse', 'step', 'text', 'blur', 'eraser'];

const state = {
  picture: null, doc: null, ctl: null, view: null, minScale: 1, router: new GestureRouter(),
  tool: 'pen', font: 'default', colorIndex: 0, width: DEFAULT_WIDTH, penOnly: false, penSeen: false, busy: false,
  pointers: new Map(), // id -> {x, y, isPen, pressed}
  hover: null, dirty: true,
  // An open PDF: {count, name, bytes, renderPage}; each page has its own drawing and undo; one page picture at a time.
  pdf: null, pageDocs: [], pageIndex: 0, pageLoading: false,
  board: null, // 'white' or 'black' while drawing on a clean board
};

// ---------- Start page ----------
document.documentElement.lang = isHebrew ? 'he' : 'en';
document.documentElement.dir = isHebrew ? 'rtl' : 'ltr';
$('tagline').textContent = t.tagline;
$('openBtn').innerHTML = icon('gallery') + `<span>${t.open}</span>`;
$('cameraBtn').innerHTML = icon('camera', 20) + `<span>${t.takePhoto}</span>`;
$('pdfBtn').innerHTML = icon('pdf', 20) + `<span>${t.openPdf}</span>`;
$('hint').textContent = t.hint;
$('aboutBtn').innerHTML = icon('info', 18) + `<span>${t.about}</span>`;
$('credit').textContent = t.developedBy;
$('forIpad').textContent = t.forIpad;
$('whiteBtn').innerHTML = icon('board', 20) + `<span>${t.whiteboard}</span>`;
$('blackBtn').innerHTML = icon('board', 20) + `<span>${t.blackboard}</span>`;
$('startKeys').innerHTML = icon('keyboard', 18) + `<span>${t.keysTip}</span>`;
$('whiteBtn').onclick = () => openBoard('white');
$('blackBtn').onclick = () => openBoard('black');
$('startKeys').onclick = showShortcuts;
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (iOS && !standalone) { $('install').textContent = t.install; $('install').hidden = false; }

$('openBtn').onclick = () => $('file').click();
$('cameraBtn').onclick = () => $('camera').click();
$('pdfBtn').onclick = () => $('pdfFile').click();
$('pdfFile').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) openPdfFile(f); };
$('camera').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); };
$('aboutBtn').onclick = () => showSheet(`
  <img src="icons/logo.png" width="72" height="72" alt="" style="margin:0 auto">
  <h2>ZoomX ${t.forIpad}</h2><p>${t.aboutText}</p>
  <p><b>${t.developedBy}</b><br>${t.copyright}<br>${t.version} ${VERSION}</p>
  <div class="buttons"><button class="secondary" data-close>${t.close}</button></div>`);
$('file').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); };
// Paste a screenshot (Cmd+V / Ctrl+V) or drop a picture on the page (iPad Split View, or a computer).
window.addEventListener('paste', (e) => {
  if (!$('sheet').hidden) return; // typing a text
  const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/'));
  if (f) { e.preventDefault(); confirmDiscard(() => openFile(f)); }
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer?.files?.[0]; if (f) confirmDiscard(() => openFile(f)); });
// Stop Safari's own page zoom on pinch.
document.addEventListener('gesturestart', (e) => e.preventDefault());

async function openFile(file) {
  if (isPdf(file)) return openPdfFile(file);
  if (file.type && !file.type.startsWith('image/')) return toast(t.notPicture);
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode(); // Safari turns photos upright (EXIF) for <img>.
    const size = fitPixelBudget(img.naturalWidth, img.naturalHeight);
    const c = document.createElement('canvas');
    c.width = size.width; c.height = size.height;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, size.width, size.height);
    closePdf();
    startEditing(c);
  } catch {
    toast(t.openFailed);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A clean board the size of the screen (white or black, like W and K in ZoomX on the PC). */
function openBoard(kind) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const size = fitPixelBudget(Math.round(window.innerWidth * dpr), Math.round(window.innerHeight * dpr));
  const c = document.createElement('canvas');
  c.width = size.width; c.height = size.height;
  const ctx = c.getContext('2d');
  ctx.fillStyle = kind === 'black' ? '#1E2227' : '#FFFFFF';
  ctx.fillRect(0, 0, c.width, c.height);
  closePdf();
  startEditing(c);
  state.board = kind;
  // Keep the chosen color, unless it would not show on this board (black on black, white on white).
  if (kind === 'black' && state.colorIndex === 7) state.colorIndex = 6;
  if (kind === 'white' && state.colorIndex === 6) state.colorIndex = 7;
  applyStyle(); refreshUi();
}

// ---------- Editor ----------
const canvas = $('view'), vctx = canvas.getContext('2d');
// Grips and hit tests use the text's real drawn width in its font.
const measureCtx = document.createElement('canvas').getContext('2d');
textMeasure.width = (text, font, size) => { measureCtx.font = fontCss(font, size); return measureCtx.measureText(text).width; };
// The bundled fonts are small; loading them all up front means a text never shows in the wrong font.
Promise.all(FONTS.map(loadFont)).then(() => invalidate());

async function openPdfFile(file) {
  if (!isPdf(file)) return toast(t.notPdf);
  showSheet(`<h2>${t.loadingPdf}</h2><div class="spinner"></div>`, false);
  try {
    const pdf = await openPdf(file);
    let first;
    try { first = await pdf.renderPage(0); } catch (e) { pdf.close(); throw e; }
    closePdf();
    state.pdf = pdf; state.pageDocs = Array.from({ length: pdf.count }, () => new Document()); state.pageIndex = 0;
    hideSheet();
    startEditing(first, state.pageDocs[0]);
  } catch {
    hideSheet(); toast(t.pdfOpenFailed);
  }
}

/** Puts the open PDF away: its pdf.js worker (which holds the whole file) is stopped. */
function closePdf() {
  state.pdf?.close();
  state.pdf = null; state.pageDocs = []; state.pageIndex = 0;
}

/** Shows page [i] of the open PDF with its own drawing (the previous page's picture is let go). */
async function goToPage(i) {
  const pdf = state.pdf;
  if (!pdf || i < 0 || i >= pdf.count || i === state.pageIndex || state.pageLoading || state.busy) return;
  state.pageLoading = true; refreshUi();
  try {
    const pic = await pdf.renderPage(i);
    if (state.pdf !== pdf) { pic.width = 0; return; } // left the editor or opened another file meanwhile
    state.pageIndex = i;
    startEditing(pic, state.pageDocs[i]);
  } catch {
    toast(t.pdfOpenFailed);
  } finally {
    state.pageLoading = false; refreshUi();
  }
}

const hasDrawing = () => (state.pdf ? state.pageDocs.some((d) => d.shapes.length) : !!state.doc?.shapes.length);

function startEditing(picture, doc = new Document()) {
  if (state.picture && state.picture !== picture) state.picture.width = 0; // let the old picture go (iPad canvas memory)
  state.picture = picture;
  state.doc = doc;
  state.ctl = new ToolController(state.doc);
  state.ctl.imageWidth = picture.width;
  state.ctl.onTextRequested = (at) => askText(at, null);
  state.ctl.onTextEdit = (old) => askText(null, old);
  state.board = null;
  applyStyle();
  $('start').hidden = true; $('editor').hidden = false;
  fit();
  refreshUi();
}

function fit() {
  const r = $('stage').getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
  if (!state.picture) return;
  const pad = 12;
  state.view = ViewTransform.fit(state.picture.width, state.picture.height, Math.max(1, r.width - 2 * pad), Math.max(1, r.height - 2 * pad)).pannedBy(pad, pad);
  state.minScale = state.view.scale;
  state.ctl?.cancel();
  invalidate();
}
new ResizeObserver(() => { if (!$('editor').hidden) fit(); }).observe($('stage'));

function invalidate() {
  if (state.dirty) return;
  state.dirty = true;
  requestAnimationFrame(paint);
}
state.dirty = false;

function paint() {
  state.dirty = false;
  const { picture, view, ctl } = state;
  if (!picture || !view) return;
  const dpr = canvas.width / canvas.clientWidth || 1;
  vctx.setTransform(1, 0, 0, 1, 0, 0);
  vctx.clearRect(0, 0, canvas.width, canvas.height);
  vctx.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.offsetX, dpr * view.offsetY);
  vctx.shadowColor = 'rgba(20,24,52,.25)'; vctx.shadowBlur = 18 / view.scale;
  vctx.drawImage(picture, 0, 0);
  vctx.shadowColor = 'transparent';
  drawShapes(vctx, picture, state.doc.shapes, ctl.preview, ctl.erasing, ctl.hidden);
  vctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // The picked shape (or where it is being dragged): a dashed frame with its grips.
  const picked = ctl.hidden ? (ctl.preview ?? ctl.selected) : ctl.selected;
  if (picked && state.tool === 'select') drawGrips(picked);
  // The Pencil hovering over the screen (iPad): a dot of the pen's color and size.
  if (state.hover) {
    const r = Math.max(3, scaledWidth(state.width, picture.width) * view.scale / 2);
    vctx.beginPath(); vctx.arc(state.hover.x, state.hover.y, r, 0, Math.PI * 2);
    vctx.fillStyle = PALETTE[state.colorIndex]; vctx.globalAlpha = 0.7; vctx.fill(); vctx.globalAlpha = 1;
    vctx.lineWidth = 1.5; vctx.strokeStyle = '#fff'; vctx.stroke();
  }
  positionSelectionActions();
}

/** The dashed frame, the corner grips and the turn grip (or a grip on each end of a line), in screen pixels. */
function drawGrips(s) {
  const { view, picture } = state, g = grips(s, picture.width, 1 / view.scale);
  const v = (p) => view.toView(p);
  if (g.shown) {
    const c = g.shown.corners().map(v);
    const path = () => { vctx.beginPath(); vctx.moveTo(c[0].x, c[0].y); for (const q of c.slice(1)) vctx.lineTo(q.x, q.y); vctx.closePath(); };
    vctx.setLineDash([]); vctx.lineWidth = 4; vctx.strokeStyle = '#fff'; path(); vctx.stroke();
    vctx.lineWidth = 2.5; vctx.strokeStyle = '#0EA5E9'; vctx.setLineDash([10, 7]); path(); vctx.stroke(); vctx.setLineDash([]);
    if (g.rotate) {
      const top = v(g.shown.toWorld(0, -g.shown.h / 2)), r = v(g.rotate);
      vctx.lineWidth = 2; vctx.strokeStyle = '#0EA5E9'; vctx.beginPath(); vctx.moveTo(top.x, top.y); vctx.lineTo(r.x, r.y); vctx.stroke();
    }
  }
  for (const p of [...g.corners, ...g.ends, ...(g.rotate ? [g.rotate] : [])]) {
    const q = v(p);
    vctx.beginPath(); vctx.arc(q.x, q.y, 9, 0, Math.PI * 2);
    vctx.fillStyle = '#fff'; vctx.fill(); vctx.lineWidth = 3; vctx.strokeStyle = '#0EA5E9'; vctx.stroke();
  }
}

/** Keeps part of the picture on the screen after a pan or zoom, so it cannot be lost. */
function clampView() {
  if (!state.view || !state.picture) return;
  state.view = state.view.clampedTo(state.picture.width, state.picture.height, canvas.clientWidth, canvas.clientHeight, 80);
}

// ---------- Pointers ----------
const local = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

function onPointer(e) {
  if (!state.picture) return;
  const isPen = e.pointerType === 'pen';
  const known = state.pointers.get(e.pointerId);
  if (e.type === 'pointermove' && isPen && e.buttons === 0) { state.hover = local(e); invalidate(); return; }
  if (e.type === 'pointerleave' || e.type === 'pointerout') { if (isPen) { state.hover = null; invalidate(); } return; }
  if (e.type === 'pointermove' && !known) return;
  e.preventDefault();

  const pressed = e.type === 'pointerdown' || (e.type === 'pointermove' && !!known?.pressed);
  const wasPressed = !!known?.pressed;
  if (e.type === 'pointerdown') try { canvas.setPointerCapture(e.pointerId); } catch { /* not a real pointer */ }
  const prev = new Map([...state.pointers].map(([id, p]) => [id, { ...p }]));
  const pos = local(e);
  state.pointers.set(e.pointerId, { ...pos, isPen, pressed });

  const touches = [...state.pointers].map(([id, p]) => ({
    id, isPen: p.isPen, pressed: id === e.pointerId ? pressed : p.pressed, wasPressed: id === e.pointerId ? wasPressed : p.pressed,
  }));
  state.ctl.tapTolerance = 8 / state.view.scale;
  state.ctl.dp = 1 / state.view.scale;
  state.router.penOnly = state.penOnly;
  const route = state.router.route(touches);
  const img = (p) => state.view.toImage(p);
  const pressure = isPen ? (e.pressure || 0.5) : 1;

  switch (route.type) {
    case 'navigate': navigate(prev); break;
    case 'cancelAndNavigate': state.ctl.cancel(); break;
    case 'down':
      if (route.cancel) state.ctl.cancel();
      if (route.id === e.pointerId) {
        if (isPen && !state.penSeen) { state.penSeen = true; setPenOnly(true); }
        state.hover = null;
        state.ctl.down(img(pos), pressure, false, isPen);
      }
      break;
    case 'move':
      if (route.id === e.pointerId) {
        // Apple Pencil sends extra points between frames: use them all for a smooth line.
        const events = e.getCoalescedEvents?.() || [e];
        for (const ce of events.length ? events : [e]) state.ctl.move(img(local(ce)), isPen ? (ce.pressure || 0.5) : 1);
      }
      break;
    case 'up':
      if (route.id === e.pointerId && e.type !== 'pointercancel') state.ctl.up(img(pos), pressure);
      else state.ctl.cancel();
      break;
  }
  if (!pressed) state.pointers.delete(e.pointerId);
  clampView();
  refreshUi();
  invalidate();
}

/** Two fingers move and zoom; one finger moves (Pencil-only mode). */
function navigate(prev) {
  const fingers = [...state.pointers].filter(([id, p]) => p.pressed && !p.isPen && prev.get(id)?.pressed);
  if (!fingers.length) return;
  if (fingers.length === 1) {
    const [id, p] = fingers[0], q = prev.get(id);
    state.view = state.view.pannedBy(p.x - q.x, p.y - q.y);
    return;
  }
  const [[ia, a], [ib, b]] = fingers, pa = prev.get(ia), pb = prev.get(ib);
  const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, pc = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
  const d = Math.hypot(a.x - b.x, a.y - b.y), pd = Math.hypot(pa.x - pb.x, pa.y - pb.y);
  let v = state.view.pannedBy(c.x - pc.x, c.y - pc.y);
  if (pd > 0) v = v.zoomedBy(d / pd, c, state.minScale);
  state.view = v;
}

for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerleave']) canvas.addEventListener(type, onPointer);
// A mouse wheel or trackpad zooms (computers).
canvas.addEventListener('wheel', (e) => {
  if (!state.view) return;
  e.preventDefault();
  state.view = state.view.zoomedBy(Math.exp(-e.deltaY / 300), local(e), state.minScale);
  clampView();
  invalidate();
}, { passive: false });

// ---------- Toolbar ----------
function buildToolbar() {
  const hint = document.createElement('div');
  hint.id = 'rotHint'; hint.className = 'rot-hint'; hint.hidden = true; hint.textContent = t.rotRectHint;
  const spin = document.createElement('div');
  spin.id = 'pageSpin'; spin.className = 'spinner page-spin'; spin.hidden = true;
  $('stage').append(hint, spin);
  $('tools').innerHTML = TOOLS.map((k) => `<button class="tool" data-tool="${k}" title="${t[k]} (${TOOL_HINTS[k]})" aria-label="${t[k]}">${icon(k)}</button>`).join('') +
    `<button class="tool action" data-action="signature" title="${t.signature}" aria-label="${t.signature}">${icon('signature')}</button>`;
  $('tools').onclick = (e) => {
    const b = e.target.closest('[data-tool], [data-action]'); if (!b) return;
    if (b.dataset.tool) selectTool(b.dataset.tool); else askSignature();
  };
  $('colors').innerHTML = PALETTE.map((c, i) => `<button class="color" data-i="${i}" style="background:${c}" aria-label="${c}"></button>`).join('');
  $('colors').onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) pickColor(+b.dataset.i); };
  $('widthLabel').textContent = t.width;
  $('width').oninput = (e) => { state.width = +e.target.value; applyStyle(); refreshUi(); };
  $('penOnly').onclick = () => setPenOnly(!state.penOnly);
  $('backBtn').innerHTML = icon('back'); $('backBtn').title = t.back;
  $('undoBtn').innerHTML = icon('undo'); $('undoBtn').title = t.undo + ' (Ctrl+Z)';
  $('redoBtn').innerHTML = icon('redo'); $('redoBtn').title = t.redo + ' (Ctrl+Y)';
  $('clearBtn').innerHTML = icon('clear'); $('clearBtn').title = t.clear + ' (E)';
  $('keysBtn').innerHTML = icon('keyboard'); $('keysBtn').title = t.shortcuts + ' (F2)'; $('keysBtn').onclick = showShortcuts;
  $('hideBtn').innerHTML = icon('expand'); $('hideBtn').title = t.hideBars + ' (H)'; $('hideBtn').onclick = toggleBars;
  $('showBars').innerHTML = icon('expand', 22); $('showBars').title = t.showBars + ' (H)'; $('showBars').setAttribute('aria-label', t.showBars);
  $('showBars').onclick = toggleBars;
  $('sendBtn').innerHTML = icon('send', 20) + `<span>${t.send}</span>`;
  $('undoBtn').onclick = () => { if (state.doc.undo()) afterHistory(); };
  $('redoBtn').onclick = () => { if (state.doc.redo()) afterHistory(); };
  $('clearBtn').onclick = () => { state.doc.clear(); afterHistory(); };
  $('backBtn').onclick = leave;
  $('prevPage').innerHTML = icon('back', 22); $('prevPage').title = t.previousPage; $('prevPage').setAttribute('aria-label', t.previousPage);
  $('nextPage').innerHTML = icon('next', 22); $('nextPage').title = t.nextPage; $('nextPage').setAttribute('aria-label', t.nextPage);
  $('prevPage').onclick = () => goToPage(state.pageIndex - 1);
  $('nextPage').onclick = () => goToPage(state.pageIndex + 1);
  $('sendBtn').onclick = send;
  $('selActions').innerHTML =
    `<button data-act="edit" style="background:var(--sky)">${icon('edit', 20)}<span>${t.edit}</span></button>` +
    `<button data-act="smaller" class="round" style="background:var(--soft)" title="${t.smaller} (-)" aria-label="${t.smaller}">${icon('minus', 22)}</button>` +
    `<button data-act="bigger" class="round" style="background:var(--soft)" title="${t.bigger} (+)" aria-label="${t.bigger}">${icon('plus', 22)}</button>` +
    `<button data-act="copy" style="background:var(--violet)">${icon('copy', 20)}<span>${t.copy}</span></button>` +
    `<button data-act="delete" style="background:var(--danger)">${icon('clear', 20)}<span>${t.delete}</span></button>`;
  $('selActions').onclick = (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'edit') { if (state.ctl.selected?.kind === 'text') askText(null, state.ctl.selected); return; }
    if (b.dataset.act === 'bigger' || b.dataset.act === 'smaller') return scaleSelected(b.dataset.act === 'bigger' ? 1.2 : 1 / 1.2);
    if (b.dataset.act === 'copy') state.ctl.copySelected(); else state.ctl.deleteSelected();
    refreshUi(); invalidate();
  };
}

function selectTool(k) {
  state.tool = k;
  if (k !== 'select') state.ctl?.deselect();
  applyStyle(); refreshUi(); invalidate();
}
/** The selected shape a step bigger or smaller (the + and - buttons and keys). */
function scaleSelected(k) {
  if (state.tool !== 'select' || !state.ctl?.selected) return;
  state.ctl.scaleSelected(k);
  refreshUi(); invalidate();
}
function setPenOnly(on) { state.penOnly = on; refreshUi(); }
/** A color button or key: the pen in that color (or the highlighter, with Shift), as on the PC. */
function pickColor(i, marker = null) {
  state.colorIndex = i;
  if (marker === true) selectTool('highlight');
  else if (marker === false && state.tool === 'highlight') selectTool('pen');
  else if (['eraser', 'blur', 'select'].includes(state.tool)) selectTool('pen');
  else { applyStyle(); refreshUi(); }
}
/** Hides the top bar and the toolbar for the whole screen to draw on (H); the small button in the corner brings them back. */
function toggleBars() {
  const bare = !$('editor').classList.contains('bare');
  $('editor').classList.toggle('bare', bare);
  $('showBars').hidden = !bare;
}
function applyStyle() {
  if (!state.ctl) return;
  state.ctl.tool = state.tool;
  state.ctl.style = { color: PALETTE[state.colorIndex], width: state.width };
}
function afterHistory() { state.ctl.cancelPending(); state.ctl.cancel(); state.ctl.dropStaleSelection(); refreshUi(); invalidate(); }

function refreshUi() {
  for (const b of $('tools').children) b.classList.toggle('on', b.dataset.tool === state.tool);
  for (const b of $('colors').children) b.classList.toggle('on', +b.dataset.i === state.colorIndex);
  const d = Math.max(4, Math.min(26, state.width * 0.65));
  $('widthDot').innerHTML = `<i style="width:${d}px;height:${d}px;color:${PALETTE[state.colorIndex]}"></i>`;
  $('penOnly').className = 'chip' + (state.penOnly ? ' on' : '');
  $('penOnly').innerHTML = icon('pencil', 18) + `<span>${t.penOnly}</span>`;
  if (state.doc) {
    $('undoBtn').disabled = !state.doc.canUndo;
    $('redoBtn').disabled = !state.doc.canRedo;
    $('clearBtn').disabled = state.doc.shapes.length === 0;
  }
  $('sendBtn').disabled = state.busy || state.pageLoading;
  $('rotHint').hidden = $('editor').hidden || !state.ctl?.pendingSide;
  $('pageSpin').hidden = !state.pageLoading;
  const pages = state.pdf?.count ?? 0;
  $('pageBar').hidden = $('editor').hidden || pages < 2;
  if (pages > 1) {
    $('pageNum').textContent = `${state.pageIndex + 1} / ${pages}`;
    $('prevPage').disabled = state.pageLoading || state.busy || state.pageIndex === 0;
    $('nextPage').disabled = state.pageLoading || state.busy || state.pageIndex === pages - 1;
  }
  $('selActions').hidden = !(state.tool === 'select' && state.ctl?.selected);
  $('selActions').querySelector('[data-act="edit"]').hidden = state.ctl?.selected?.kind !== 'text';
  for (const act of ['bigger', 'smaller']) $('selActions').querySelector(`[data-act="${act}"]`).hidden = !state.ctl?.canScaleSelected;
}

function positionSelectionActions() {
  const bar = $('selActions');
  if (bar.hidden) return;
  bar.style.bottom = `${$('editor').getBoundingClientRect().bottom - $('stage').getBoundingClientRect().bottom + 14}px`;
}

// A keyboard on the iPad: the same keys as ZoomX on the PC (src/keys.js; F2 shows them).
window.addEventListener('keydown', (e) => {
  if (!$('sheet').hidden) {
    if (e.code === 'Escape' && !e.target.closest?.('input')) hideSheet();
    return;
  }
  if (e.target.closest?.('input, textarea')) return;
  const a = keyAction(e);
  if (!a) return;
  const editing = !$('editor').hidden && state.ctl;
  // On the start page only opening something and the shortcuts sheet work.
  if (!editing && !['board', 'open', 'keys'].includes(a.type)) return;
  e.preventDefault();
  if (e.repeat && !['width', 'undo', 'redo', 'scale'].includes(a.type)) return;
  switch (a.type) {
    case 'tool': selectTool(a.tool); break;
    case 'color': pickColor(a.index, a.marker); break;
    case 'width': state.width = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, state.width + a.by)); $('width').value = state.width; applyStyle(); refreshUi(); break;
    case 'undo': if (state.doc.undo()) afterHistory(); break;
    case 'redo': if (state.doc.redo()) afterHistory(); break;
    case 'clear': state.doc.clear(); afterHistory(); break;
    case 'scale': scaleSelected(a.k); break;
    case 'delete': if (state.ctl.selected) { state.ctl.deleteSelected(); refreshUi(); invalidate(); } break;
    case 'escape':
      if (state.ctl.pendingSide) { state.ctl.cancelPending(); refreshUi(); invalidate(); }
      else if (state.ctl.selected) { state.ctl.deselect(); refreshUi(); invalidate(); }
      else if ($('editor').classList.contains('bare')) toggleBars();
      else leave();
      break;
    case 'board': confirmDiscard(() => openBoard(a.kind)); break;
    case 'bars': toggleBars(); break;
    case 'copy': copyPicture(); break;
    case 'send': send(); break;
    case 'open': confirmDiscard(() => $('file').click()); break;
    case 'keys': showShortcuts(); break;
    case 'prevPage': goToPage(state.pageIndex - 1); break;
    case 'nextPage': goToPage(state.pageIndex + 1); break;
  }
});

/** The list of keyboard shortcuts (F2). */
function showShortcuts() {
  const groups = SHEET.map(([title, rows]) => `<h3>${t[title]}</h3><table class="keys">${rows.map(([keys, label]) =>
    `<tr><td>${t[label]}</td><td><kbd>${keys}</kbd></td></tr>`).join('')}</table>`).join('');
  showSheet(`<h2>${icon('keyboard')} ${t.shortcuts}</h2><p>${t.ctrlNote}</p><div class="keys-list">${groups}</div>
    <div class="buttons"><button class="secondary" data-close>${t.close}</button></div>`);
}

/** Ctrl+C: the marked-up picture (this page, in a PDF) to the clipboard, to paste in another app. */
function copyPicture() {
  if (!state.picture || state.busy) return;
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') return toast(t.copyFailed);
  const { picture, doc } = state;
  // Safari wants the clipboard item while the key press is still going; the picture follows as a promise.
  const png = Promise.all(FONTS.map(loadFont)).then(() => exportBlob(picture, doc.shapes));
  navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]).then(() => toast(t.copied), () => toast(t.copyFailed));
}

// ---------- Text ----------
/** The text sheet, for a new text at [at] or to change [old]: the words and one of six fonts. */
function askText(at, old) {
  let font = old ? (old.font || 'default') : state.font;
  const chips = FONTS.map((f) => `<button class="font-chip" data-font="${f}" style="font:${fontCss(f, 18)}">${t.fontNames[f]}</button>`).join('');
  showSheet(`${old ? `<h2>${t.editText}</h2>` : ''}
    <input type="text" id="textIn" placeholder="${t.textHint}" dir="auto" enterkeyhint="done">
    <span class="label">${t.font}</span><div class="fonts" id="fontChips">${chips}</div>
    <div class="buttons"><button class="secondary" data-close>${t.cancel}</button><button class="primary" id="textOk">${t.ok}</button></div>`);
  const input = $('textIn');
  if (old) input.value = old.text;
  const showFont = () => {
    input.style.font = fontCss(font, 20);
    for (const b of $('fontChips').children) b.classList.toggle('on', b.dataset.font === font);
  };
  $('fontChips').onclick = (e) => { const b = e.target.closest('[data-font]'); if (!b) return; font = b.dataset.font; showFont(); input.focus(); };
  const commit = () => {
    state.font = font; state.ctl.font = font;
    if (old) state.ctl.editText(old, input.value, font); else state.ctl.commitText(at, input.value, font);
    hideSheet(); refreshUi();
    loadFont(font).then(() => invalidate());
  };
  $('textOk').onclick = commit;
  input.onkeydown = (e) => { if (e.key === 'Enter') commit(); };
  showFont();
  input.focus(); // still inside the tap, so the iPad opens the keyboard
}

// ---------- Signature ----------
const INKS = ['#141414', '#1D3FBF', '#D0202E'];

/** With a saved signature: show it, add it or draw a new one; otherwise the pad. */
function askSignature() {
  const saved = loadSignature();
  if (!saved) return signaturePad();
  showSheet(`<h2>${t.signature}</h2><canvas class="sig-saved" id="sigSaved"></canvas>
    <div class="buttons"><button class="secondary" data-close>${t.cancel}</button>
      <button class="secondary" id="sigNew">${t.newSignature}</button><button class="primary" id="sigAdd">${t.addSignature}</button></div>`);
  const c = $('sigSaved'), r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
  const ctx = c.getContext('2d'), pad = 14 * dpr;
  let h = c.height - 2 * pad, w = h * saved.aspect;
  if (w > c.width - 2 * pad) { w = c.width - 2 * pad; h = w / saved.aspect; }
  const x0 = (c.width - w) / 2, y0 = (c.height - h) / 2;
  drawShapes(ctx, c, [shape('signature', { color: saved.color, width: 6 }, { a: { x: x0, y: y0 }, b: { x: x0 + w, y: y0 + h }, strokes: saved.strokes })]);
  $('sigNew').onclick = signaturePad;
  $('sigAdd').onclick = () => { hideSheet(); addSignature(saved); };
}

/** The white pad: sign with a finger or the Pencil, in black, blue or red. */
function signaturePad() {
  let ink = INKS[0], lines = [];
  showSheet(`<h2>${t.signature}</h2><p>${t.signHere}</p><canvas class="sig-pad" id="sigPad"></canvas>
    <div class="sig-row" id="inks">${INKS.map((c) => `<button class="ink" data-ink="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}
      <button class="secondary" id="sigClear">${t.clearSignature}</button></div>
    <p>${t.signatureKept}</p>
    <div class="buttons"><button class="secondary" data-close>${t.cancel}</button><button class="primary" id="sigUse" disabled>${t.addSignature}</button></div>`);
  const c = $('sigPad'), dpr = window.devicePixelRatio || 1, ctx = c.getContext('2d');
  let padW = 0;
  // Sized to the pad as shown; turning the phone stretches the lines with the pad, so they stay under the finger.
  const size = () => {
    const r = c.getBoundingClientRect();
    if (!r.width) return;
    if (padW && r.width !== padW) { const k = r.width / padW; lines = lines.map((l) => l.map((p) => ({ x: p.x * k, y: p.y }))); }
    padW = r.width; c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
  };
  const redraw = () => {
    if (!c.isConnected) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.strokeStyle = ctx.fillStyle = ink; ctx.lineWidth = 3; ctx.lineCap = ctx.lineJoin = 'round';
    for (const l of lines) {
      ctx.beginPath(); ctx.moveTo(l[0].x, l[0].y); for (const p of l) ctx.lineTo(p.x, p.y);
      if (l.length === 1) { ctx.arc(l[0].x, l[0].y, 1.5, 0, Math.PI * 2); ctx.fill(); } else ctx.stroke();
    }
    $('sigUse').disabled = !lines.length;
    for (const b of $('inks').querySelectorAll('[data-ink]')) b.classList.toggle('on', b.dataset.ink === ink);
  };
  let active = null;
  const at = (e) => { const b = c.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  c.onpointerdown = (e) => { if (active !== null) return; active = e.pointerId; c.setPointerCapture?.(e.pointerId); lines.push([at(e)]); redraw(); };
  c.onpointermove = (e) => {
    if (e.pointerId !== active) return;
    const events = e.getCoalescedEvents?.() || [];
    for (const ce of events.length ? events : [e]) lines[lines.length - 1].push(at(ce));
    redraw();
  };
  c.onpointerup = c.onpointercancel = (e) => { if (e.pointerId === active) active = null; };
  $('inks').onclick = (e) => { const b = e.target.closest('[data-ink]'); if (b) { ink = b.dataset.ink; redraw(); } };
  $('sigClear').onclick = () => { lines = []; redraw(); };
  const watch = new ResizeObserver(() => { if (!c.isConnected) return watch.disconnect(); size(); redraw(); });
  watch.observe(c);
  $('sigUse').onclick = () => {
    const sig = fromDrawing(lines, ink);
    if (!sig) return;
    saveSignature(sig); hideSheet(); addSignature(sig);
  };
  size(); redraw();
}

/** Adds the signature in the middle of what is on the screen, selected so it can be moved and resized at once. */
function addSignature(sig) {
  const { view, picture } = state;
  if (!view || !picture) return;
  const vw = canvas.clientWidth, vh = canvas.clientHeight, c = view.toImage({ x: vw / 2, y: vh / 2 });
  const w = Math.min(picture.width * 0.4, (vw / view.scale) * 0.6), h = w / sig.aspect;
  const s = shape('signature', { color: sig.color, width: state.width },
    { a: { x: c.x - w / 2, y: c.y - h / 2 }, b: { x: c.x + w / 2, y: c.y + h / 2 }, strokes: sig.strokes });
  state.doc.add(s);
  selectTool('select');
  state.ctl.selectShape(s);
  refreshUi(); invalidate();
}

// ---------- Send ----------
// Safari only opens the Share menu straight from a tap, so the file is prepared first and a second tap sends it.
async function send() {
  if (state.busy || state.pageLoading || !state.picture) return;
  const pdf = state.pdf;
  state.busy = true; refreshUi();
  showSheet(`<h2>${pdf ? t.preparingPdf : t.preparing}</h2><div class="spinner"></div>`, false);
  let file, note = '';
  try {
    await Promise.all(FONTS.map(loadFont));
    if (pdf) {
      const blob = await buildPdf(pdf, state.pageDocs.map((d) => d.shapes), { index: state.pageIndex, picture: state.picture });
      file = new File([blob], `${baseName(pdf.name)}-ZoomX.pdf`, { type: 'application/pdf' });
      note = blob.rebuilt ? t.rebuiltNote : state.pageDocs.some((d) => d.shapes.some((x) => x.kind === 'blur')) ? t.blurNote : '';
    } else {
      const blob = await exportBlob(state.picture, state.doc.shapes);
      const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
      file = new File([blob], `ZoomX-${stamp}.png`, { type: 'image/png' });
    }
  } catch {
    state.busy = false; refreshUi(); hideSheet(); toast(t.exportFailed); return;
  }
  state.busy = false; refreshUi();
  const url = URL.createObjectURL(file);
  const canShare = !!navigator.canShare?.({ files: [file] });
  const preview = pdf
    ? `<div class="pdf-ready">${icon('pdf', 40)}<b>${file.name}</b><span>${t.pageCount(pdf.count)}</span>${note ? `<span>${note}</span>` : ''}</div>`
    : `<img src="${url}" alt="" style="max-height:34vh;max-width:100%;object-fit:contain;border-radius:12px;margin:0 auto;box-shadow:0 4px 16px rgba(0,0,0,.15)">`;
  showSheet(`<h2>${pdf ? t.readyPdf : t.ready}</h2>
    ${preview}
    ${canShare ? `<p>${pdf ? t.shareTipPdf : t.shareTip}</p>` : ''}
    <div class="buttons">
      ${canShare ? `<button class="primary" id="shareNow">${icon('send', 20)}<span>${t.shareNow}</span></button>` : ''}
      <a class="secondary" href="${url}" download="${file.name}">${pdf ? t.downloadPdf : t.download}</a>
      <button class="secondary" data-close>${t.close}</button>
    </div>`, true, () => URL.revokeObjectURL(url));
  if (canShare) $('shareNow').onclick = () => navigator.share({ files: [file] }).catch(() => {});
}

// ---------- Leaving ----------
function leave() { confirmDiscard(closeEditor); }
/** Runs [then] at once when nothing is drawn; otherwise asks first, because what was drawn will be lost. */
function confirmDiscard(then) {
  if ($('editor').hidden || !hasDrawing()) return then();
  showSheet(`<h2>${t.discardTitle}</h2><p>${t.discardText}</p>
    <div class="buttons"><button class="secondary" data-close>${t.cancel}</button><button class="danger" id="leaveOk">${t.discard}</button></div>`);
  $('leaveOk').onclick = () => { hideSheet(); then(); };
}
function closeEditor() {
  $('editor').hidden = true; $('start').hidden = false;
  if ($('editor').classList.contains('bare')) toggleBars();
  if (state.picture) state.picture.width = 0;
  state.picture = null; state.doc = null; state.ctl = null; state.pointers.clear();
  closePdf();
  $('pageBar').hidden = true;
}

// ---------- Sheets and messages ----------
let onSheetClosed = null;
function showSheet(html, closable = true, onClose = null) {
  onSheetClosed?.(); onSheetClosed = onClose;
  const back = $('sheet');
  back.firstElementChild.innerHTML = html;
  back.hidden = false;
  let pressedBack = false;
  back.onpointerdown = (e) => { pressedBack = e.target === back; };
  back.onclick = (e) => {
    if (!closable) return;
    if (e.target.closest('[data-close]') || (e.target === back && pressedBack)) hideSheet();
    pressedBack = false;
  };
}
function hideSheet() { $('sheet').hidden = true; onSheetClosed?.(); onSheetClosed = null; }
let toastTimer;
function toast(msg) {
  const el = $('toast'); el.textContent = msg; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

buildToolbar();
refreshUi();
// For the browser smoke test (tests/smoke.html): read the drawing and where the grips are on the screen.
if (location.pathname.endsWith('/tests/smoke.html')) {
  window.__zx = {
    get doc() { return state.doc; }, selected: () => state.ctl?.selected,
    picture: () => state.picture && { width: state.picture.width, height: state.picture.height },
    grips: () => {
      const g = grips(state.ctl.selected, state.picture.width, 1 / state.view.scale), v = (p) => state.view.toView(p);
      return { corners: g.corners.map(v), rotate: g.rotate && v(g.rotate), ends: g.ends.map(v) };
    },
  };
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => {});
  // A new version took over: reload once while on the start page; while editing, the next start gets it.
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && $('editor').hidden) location.reload(); });
}
