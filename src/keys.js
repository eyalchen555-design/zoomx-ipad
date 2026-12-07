// Keyboard shortcuts for an iPad with a keyboard: the same keys as ZoomX on Windows. No DOM here (tested with Node).
// Keys are read by their place on the keyboard (KeyboardEvent.code), so they work with a Hebrew keyboard and with
// Option (Alt), which on an iPad types special letters instead. Cmd works wherever Windows uses Ctrl.

/** Color keys: R G B Y O P are the first six colors, Alt+W B P T N G the other six (PALETTE order). */
const COLOR_KEYS = { KeyR: 0, KeyG: 1, KeyB: 2, KeyY: 3, KeyO: 4, KeyP: 5 };
const ALT_COLOR_KEYS = { KeyW: 6, KeyB: 7, KeyP: 8, KeyT: 9, KeyN: 10, KeyG: 11 };

/** One-letter tool keys, as on Windows. */
export const TOOL_KEYS = {
  KeyF: 'pen', KeyU: 'highlight', KeyI: 'line', KeyV: 'arrow', KeyD: 'doubleArrow', KeyQ: 'rect', KeyA: 'rotRect',
  KeyJ: 'ellipse', KeyN: 'step', KeyT: 'text', KeyX: 'blur',
};

/** What each tool's key is, for the button tooltips and the shortcuts sheet. */
export const TOOL_HINTS = {
  select: 'Ctrl+Q', pen: 'F', highlight: 'U', line: 'I', arrow: 'V', doubleArrow: 'D', rect: 'Q', rotRect: 'A',
  ellipse: 'J', step: 'N', text: 'T', blur: 'X', eraser: 'Ctrl+E',
};

/**
 * The action for a key press {code, key, ctrlKey, metaKey, altKey, shiftKey}, or null when ZoomX does not use it
 * (then the iPad handles it as usual). Actions: {type: 'tool', tool} | {type: 'color', index, marker} |
 * {type: 'undo'|'redo'|'clear'|'delete'|'escape'|'copy'|'send'|'open'|'bars'|'keys'|'prevPage'|'nextPage'} |
 * {type: 'width', by} | {type: 'scale', k} | {type: 'board', kind: 'white'|'black'}.
 */
export function keyAction(e) {
  const ctrl = !!(e.ctrlKey || e.metaKey), alt = !!e.altKey, shift = !!e.shiftKey, code = e.code || '';
  if (ctrl && !alt) {
    switch (code) {
      case 'KeyZ': return { type: shift ? 'redo' : 'undo' };
      case 'KeyY': return shift ? null : { type: 'redo' };
      case 'KeyQ': return shift ? null : { type: 'tool', tool: 'select' };
      case 'KeyE': return { type: 'tool', tool: 'eraser' };
      case 'KeyC': return { type: 'copy' };
      case 'KeyS': return { type: 'send' };
      case 'KeyO': return shift ? null : { type: 'open' };
      // Ctrl only: Cmd+W and Cmd+K belong to the iPad.
      case 'KeyW': return e.ctrlKey && !shift ? { type: 'board', kind: 'white' } : null;
      case 'KeyK': return e.ctrlKey && !shift ? { type: 'board', kind: 'black' } : null;
      default: return null;
    }
  }
  if (ctrl) return null;
  if (alt) return code in ALT_COLOR_KEYS ? { type: 'color', index: ALT_COLOR_KEYS[code], marker: shift } : null;
  if (code in COLOR_KEYS) return { type: 'color', index: COLOR_KEYS[code], marker: shift };
  if (shift) {
    switch (code) {
      case 'KeyE': return { type: 'tool', tool: 'eraser' };
      case 'KeyX': return { type: 'tool', tool: 'blur' };
      case 'Slash': return { type: 'keys' }; // "?"
      case 'Equal': return { type: 'scale', k: 1.2 }; // "+"
      default: return null;
    }
  }
  if (code in TOOL_KEYS) return { type: 'tool', tool: TOOL_KEYS[code] };
  switch (code) {
    case 'KeyE': return { type: 'clear' };
    case 'KeyW': return { type: 'board', kind: 'white' };
    case 'KeyK': return { type: 'board', kind: 'black' };
    case 'KeyH': return { type: 'bars' };
    case 'Equal': case 'NumpadAdd': return { type: 'scale', k: 1.2 };
    case 'Minus': case 'NumpadSubtract': return { type: 'scale', k: 1 / 1.2 };
    case 'ArrowUp': return { type: 'width', by: 2 };
    case 'ArrowDown': return { type: 'width', by: -2 };
    case 'PageUp': return { type: 'prevPage' };
    case 'PageDown': return { type: 'nextPage' };
    case 'Delete': case 'Backspace': return { type: 'delete' };
    case 'Escape': return { type: 'escape' };
    case 'F2': return { type: 'keys' };
    default: return null;
  }
}

/** The rows of the shortcuts sheet: [keys, text key in i18n], grouped. */
export const SHEET = [
  ['tools', [['F', 'pen'], ['U', 'highlight'], ['I', 'line'], ['V', 'arrow'], ['D', 'doubleArrow'], ['Q', 'rect'],
    ['A', 'rotRect'], ['J', 'ellipse'], ['N', 'step'], ['T', 'text'], ['X', 'blur'], ['Ctrl+Q', 'select'],
    ['Ctrl+E / Shift+E', 'eraser']]],
  ['colorsTitle', [['R G B Y O P', 'keyColors'], ['Alt+W B P T N G', 'keyMoreColors'], ['Shift + ' + 'R…', 'keyMarkerColor'],
    ['↑ / ↓', 'width']]],
  ['actions', [['Ctrl+Z', 'undo'], ['Ctrl+Y / Ctrl+Shift+Z', 'redo'], ['E', 'clear'], ['Delete', 'delete'], ['+ / -', 'keyScale'],
    ['W / Ctrl+W', 'whiteboard'], ['K / Ctrl+K', 'blackboard'], ['H', 'hideBars'], ['Ctrl+C', 'copyPicture'],
    ['Ctrl+S', 'send'], ['Ctrl+O', 'open'], ['Page Up / Down', 'keyPages'], ['Esc', 'back'], ['F2 / ?', 'shortcuts']]],
];
