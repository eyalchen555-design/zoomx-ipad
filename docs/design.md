# ZoomX Web (iPhone): annotate a picture and send it — short design

Status: proposed, waiting for the owner's approval. Size: a project (a small web app).

## Intent
The owner wants ZoomX on an iPhone too. Without a Mac or a paid Apple account, it is a web app installed from Safari
("Add to Home Screen"): pick a picture from Photos, mark it up, send it on. Developed by Eyal Chen.

## Approaches
- A. Native iPhone app (SwiftUI): needs a Mac and a $99/year Apple account. Not picked.
- **B. Installable web app (PWA), hosted free on GitHub Pages. Picked by the owner.**

## Design
- **Same tools as the Android app:** pen, highlighter, line, arrow, double arrow, rectangle, ellipse, step numbers, text,
  blur, eraser, clear all, undo/redo, 12 ZoomX colors, width slider. Two fingers move and zoom.
- **Apple Pencil** (iPad): pressure-sensitive width; while the Pencil is used, fingers only move and zoom ("Pencil only").
- **Open:** a "Open picture" button (iPhone's photo picker / Files / camera). iPhone does not let web apps appear in
  the Share menu, so "Screenshot → Share → ZoomX" is not possible; the screenshot is opened from inside ZoomX.
- **Send / Save:** the iPhone Share sheet (WhatsApp, Mail, "Save Image" to Photos…) with the PNG at full size; a
  download when sharing is not available (computer browsers).
- **Offline:** works without internet after the first visit (service worker). Hebrew or English by the phone's language.
- **Tech:** plain HTML, CSS and JavaScript with a canvas, no build step; the same toolbar icons as the Windows and
  Android apps. Folder `C:\PROJECTS\ZoomX-Web`, its own git repo.
- **Hosting:** a **public** GitHub repository on the owner's account with GitHub Pages
  (`https://<account>.github.io/zoomx/`). Free Pages needs a public repo, so the code is visible to anyone; nothing
  private is in it. Pictures never leave the phone (everything runs in the browser).
- **Tests:** unit tests for the model and geometry run with Node; the owner tests on the iPhone with a checklist.

## Non-goals
Appearing in the iPhone Share menu, App Store, accounts or cloud storage.
