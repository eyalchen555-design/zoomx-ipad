// The text typefaces (same as ZoomX Android). The five bundled ones are SIL Open Font License files in fonts/.
export const FONTS = ['default', 'rounded', 'display', 'classic', 'handwriting', 'condensed'];
const FAMILY = { rounded: 'Varela Round', display: 'Secular One', classic: 'Suez One', handwriting: 'Amatic SC', condensed: 'Karantina' };
const SYSTEM = '-apple-system, "Segoe UI", Roboto, Arial, sans-serif';

/** The canvas/CSS font for a choice: the system's bold sans-serif, or the bundled family. */
export function fontCss(font, size) {
  const f = FAMILY[font];
  return f ? `${size}px "${f}", ${SYSTEM}` : `bold ${size}px ${SYSTEM}`;
}

/** Waits until a bundled font can be drawn (resolves at once for the system font, and on any error). */
export function loadFont(font) {
  if (!FAMILY[font] || typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  return document.fonts.load(fontCss(font, 32), 'אבג Abc').then(() => {}, () => {});
}
