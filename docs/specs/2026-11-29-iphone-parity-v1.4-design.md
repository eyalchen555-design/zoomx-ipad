# ZoomX Web 1.4: the Android 1.2–1.4 features on iPhone — design

Status: approved by the owner on 2026-11-29. Size: a project.

## Intent
The owner wants the iPhone version (this web app) to do everything ZoomX Android 1.4 does. Android gained three
versions after the web app was released (1.0, 26.11): camera, text editing and fonts (1.2); angled rectangle and
resize/turn grips (1.3); PDF with signature (1.4). The web app gets the same features, the same rules and the same
look, and its version becomes 1.4 to match.

## Goals
1. **Camera:** a "Take a photo" button on the start page opens the iPhone camera; the shot opens in the editor.
2. **Text:** the text sheet shows six fonts (Regular = system bold, Rounded = Varela Round, Headline = Secular One,
   Classic = Suez One, Handwriting = Amatic SC, Narrow = Karantina). Tapping a text with the Text tool, or tapping a
   selected text again, opens it for editing; an "Edit" button appears next to Copy/Delete when a text is selected;
   blank text removes it; dragging moves it. One undo step per edit.
3. **Angled rectangle tool** (after Rectangle): drag the first side, then drag or tap to set the width. The pending
   side stays visible; another tool, undo or clear forgets it.
4. **Grips on the selection:** corner grips resize with the opposite corner fixed (text, step numbers and signatures
   keep proportions); a turn grip above the frame turns the shape and snaps to every 45° within 4°; lines and arrows
   get a grip on each end. Strokes, rectangles, angled rectangles, ellipses and text can turn; an upright rectangle
   becomes an angled one when turned. Text frames and hit tests use the real drawn width of the font.
5. **PDF:** "Open a PDF" on the start page (iPhone Files). Pages are drawn about 200 dpi (long side at most 2400 px),
   one in memory at a time, each with its own drawing and undo; a page bar "‹ 2 / 5 ›" moves between them.
   Send makes a new PDF and opens the Share sheet ("Save to Files", WhatsApp, Mail…); a download on computers.
6. **Signature:** a toolbar button. The first time, a pad to sign on (finger or Pencil, black / blue / red, Clear);
   kept on the phone for next time ("Add signature" or "New signature"). Added in the middle of the screen, selected,
   as a shape that moves and resizes evenly. Works on pictures too.

## Non-goals
Opening a PDF from the iPhone Share menu or "Open with" (web apps cannot), saving straight into a folder, filling PDF
forms, password-protected PDFs (a message says it cannot be opened), syncing the signature between devices.

## Anti-goals
- The app stops working offline, or a PDF/picture leaves the phone (everything stays in the browser).
- A sent PDF loses the original page quality (text turned into a blurry picture).
- A big PDF closes Safari (memory).

## Constraints
- Plain HTML/CSS/JS modules, no build step; hosted on GitHub Pages from the public repo; Node tests for logic.
- iPhone Safari canvas limit (16.7 MP) and memory: one page picture at a time.
- Safari opens the Share sheet only from a tap: keep the existing "prepare, then tap Send / Save" flow.
- Same rules and numbers as the Android code (`ShapeEdit.kt`, `ToolController.kt`, `HitTest.kt`, `SavedSignature.kt`,
  `PdfMath.kt`); the logic is ported, not reinvented.

## Approaches (PDF output — the one real choice)
- **A. Original page kept, drawing laid on top as a transparent picture (picked, owner approved).** The original page
  stays vector (sharp, selectable text, small file); the drawing is a PNG at the page's drawing resolution placed over
  the whole page. Blur works because the overlay's blur areas are taken from the drawn page picture.
- B. As Android: each page becomes a picture plus lines. Loses the page's text quality and makes big files.
- C. Drawing written as PDF vector paths. Sharpest, but every shape, font and the blur would need a second renderer.

## Decided how
- **Libraries, stored in the app (`vendor/`) so it works offline:** pdf.js 3.11.174 legacy build (reads and draws
  pages; runs on older iPhones) and pdf-lib 1.17.1 (writes the new PDF). Both are loaded only when a PDF is opened or
  sent, so pictures stay fast. Both are cached by the service worker.
- **Fonts:** the five Android TTF files copied to `fonts/` (SIL OFL), loaded with `@font-face`; drawing waits for the
  chosen font to load.
- **Camera:** a second hidden `<input type=file accept=image/* capture=environment>`; iPhone shows its own
  "Use Photo / Retake".
- **Signature storage:** `localStorage` key `zoomx.signature` (JSON), every access in try/catch; a home-screen web
  app's storage is not cleared by Safari's 7-day rule.
- **Version** 1.4 in About; `CACHE` in `sw.js` bumped; README and phone checklist updated.

## Left to the builder
Module split, exact grip drawing (Android look: white circles with a sky-blue ring, turn grip on a short stem), page
bar styling, how PDF page rotation is mapped when placing the overlay (must be correct for 0/90/180/270), tests.
