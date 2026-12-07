// The saved signature (port of ZoomX Android SavedSignature.kt): drawn once on the pad, kept on this phone only.
const KEY = 'zoomx.signature';

/** The pad drawing trimmed to its own box with a small margin: {strokes in 0..1, aspect = w/h, color}; null when empty. */
export function fromDrawing(lines, color) {
  const pts = lines.flat();
  if (!pts.length) return null;
  // A loop, not Math.min(...points): a long Pencil signature has too many points to spread.
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const margin = Math.max(x1 - x0, y1 - y0) * 0.04 + 1, w = x1 - x0 + 2 * margin, h = y1 - y0 + 2 * margin;
  const strokes = lines.filter((l) => l.length).map((l) => l.map((p) => ({ x: (p.x - x0 + margin) / w, y: (p.y - y0 + margin) / h })));
  return { strokes, aspect: w / h, color };
}

/** The signature kept on this phone, or null (none, unreadable, or storage blocked). */
export function loadSignature() {
  try {
    const s = JSON.parse(globalThis.localStorage.getItem(KEY));
    const ok = s && Array.isArray(s.strokes) && s.strokes.length && s.aspect > 0 && typeof s.color === 'string';
    return ok ? s : null;
  } catch { return null; }
}

/** Keeps the signature for next time; silently does nothing when storage is blocked. */
export function saveSignature(s) {
  try { globalThis.localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: not remembered */ }
}
