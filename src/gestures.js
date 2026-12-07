// Decides who draws: the Apple Pencil always draws, even with a palm already on the screen; while it draws, fingers
// are ignored. In Pencil-only mode fingers only move and zoom; otherwise one finger draws and a second turns it into zoom.

export class GestureRouter {
  penOnly = false;
  #drawing = null; #drawingIsPen = false; #navigating = false;

  /** touches: [{id, isPen, pressed, wasPressed}] → {type: none|navigate|cancelAndNavigate|down|move|up, id?} */
  route(touches) {
    // A new Pencil touch takes over from a finger (or palm) that is drawing: the finger's mark is dropped.
    const newPen = touches.find((t) => t.isPen && t.pressed && !t.wasPressed);
    if (newPen && this.#drawing !== null && !this.#drawingIsPen) {
      this.#drawing = newPen.id; this.#drawingIsPen = true; this.#navigating = false;
      return { type: 'down', id: newPen.id, cancel: true };
    }
    if (this.#drawing !== null) {
      const id = this.#drawing, cur = touches.find((t) => t.id === id);
      if (!cur || !cur.pressed) { this.#drawing = null; return { type: 'up', id }; }
      if (!this.#drawingIsPen && touches.filter((t) => !t.isPen && t.pressed).length >= 2) {
        this.#drawing = null; this.#navigating = true; return { type: 'cancelAndNavigate' };
      }
      return { type: 'move', id };
    }
    const pen = touches.find((t) => t.isPen && t.pressed && !t.wasPressed);
    if (pen) { this.#drawing = pen.id; this.#drawingIsPen = true; this.#navigating = false; return { type: 'down', id: pen.id }; }
    if (this.#navigating) {
      if (touches.some((t) => !t.isPen && t.pressed)) return { type: 'navigate' };
      this.#navigating = false; return { type: 'none' };
    }
    const down = touches.find((t) => t.pressed && !t.wasPressed);
    if (!down) return { type: 'none' };
    if (this.penOnly || touches.filter((t) => t.pressed).length >= 2) { this.#navigating = true; return { type: 'navigate' }; }
    this.#drawing = down.id; this.#drawingIsPen = false;
    return { type: 'down', id: down.id };
  }
}
