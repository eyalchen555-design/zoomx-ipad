# ZoomX for iPad (web app)

Mark up a screenshot, a photo, a PDF or a whiteboard on the iPad and send it on. Developed by Eyal Chen / פותח על ידי אייל חן.

גרסה: **iPad 1.1** (נבנתה מ־ZoomX לאייפון 1.4, עם תוספות לאייפד). תיקייה: `C:\PROJECTS\ZoomX-iPad`.

## מה אפשר ומה אי אפשר באייפד
אפל לא מרשה לשום אפליקציה באייפד לצייר מעל אפליקציות אחרות. לכן ZoomX באייפד לא "צף" מעל המסך כמו במחשב:
מצלמים מסך (כפתור עליון + הגברת קול), פותחים את התמונה ב־ZoomX ומסמנים עליה. אפשר גם לסמן על תמונה, PDF או לוח לבן/שחור.

## התקנה באייפד
1. פותחים ב־**Safari** את כתובת האפליקציה.
2. לוחצים **שיתוף** (הריבוע עם החץ) ← **הוספה למסך הבית** ← **הוסף**.
3. אייקון ZoomX מופיע במסך הבית. אחרי הפעם הראשונה הוא עובד גם בלי אינטרנט.

## מה חדש לעומת גרסת האייפון
- **לוח לבן / לוח שחור** – מסך הפתיחה, או המקשים W / K (כמו במחשב).
- **קיצורי מקשים כמו ZoomX במחשב** כשמחוברת מקלדת לאייפד (Magic Keyboard וכו'). F2 או הכפתור עם המקלדת מציג את כולם.
  במקום Ctrl אפשר גם ⌘; מקש Alt הוא Option (⌥). המקשים עובדים גם כשהמקלדת בעברית.
  - כלים: F עט, U מרקר, I קו, V חץ, D חץ כפול, Q מלבן, A מלבן באלכסון, J אליפסה, N מספרים, T טקסט, X טשטוש,
    Ctrl+Q בחירה, Ctrl+E או Shift+E מחק.
  - צבעים: R G B Y O P, ועוד שישה עם Alt: W B P T N G. Shift + צבע = מרקר בצבע הזה. חצים ↑ ↓ משנים עובי.
  - פעולות: Ctrl+Z ביטול, Ctrl+Y חזרה, E ניקוי הכול, Delete מחיקת הצורה שנבחרה, H הסתרת הסרגלים, Ctrl+C העתקת
    התמונה המסומנת (להדבקה בווטסאפ/מייל), Ctrl+S שליחה, Ctrl+O פתיחת תמונה, Page Up/Down עמודים ב־PDF, Esc חזרה.
- **מסך מלא לציור** – הכפתור עם ארבע הפינות (או H) מסתיר את הסרגלים; הכפתור העגול בפינה מחזיר אותם.
- **מסך רחב** – כל הכלים גלויים בלי גלילה, כפתורים גדולים יותר, חלונות באמצע המסך. לרוחב: הכלים והצבעים בשורה נמוכה אחת.
- **הדבקה וגרירה** – ⌘V מדביק צילום מסך, וגרירת תמונה מאפליקציה אחרת (Split View) פותחת אותה.
- Apple Pencil (כמו קודם): לחיצה חזקה = קו עבה, נקודה מראה איפה העט מרחף, ואחרי נגיעת העט הראשונה האצבעות רק מזיזות.

מה שיש במחשב ואין באייפד: ציור מעל אפליקציות אחרות, הגדלה (Zoom) של המסך החי, סמן לייזר, זרקור, זכוכית מגדלת,
חותמות, קו שבור (M) וקיצור גלובלי (Alt+S) – אלה דורשים גישה למסך שאפל לא נותנת, או שלא הועברו עדיין.

## גרסאות
- **1.1** (7.12.2026) – הגדלה והקטנה של צורה שנבחרה (למשל מספרים): כפתורי ＋ ו־－ בסרגל הבחירה, או המקשים + ו־-.
  סביב צורה קטנה המסגרת רחבה יותר, כך שהידיות לא מסתירות אותה ואפשר לגרור את הצורה עצמה כדי להזיז אותה.
- **1.0** (7.12.2026) – גרסה ראשונה לאייפד.

## iPad checklist
1. Install from Safari (Add to Home Screen); the icon and the name "ZoomX" are right; it opens full screen.
2. Start page: Whiteboard / Blackboard open a clean board the size of the screen; draw, Send → the PNG is the board.
3. Portrait and landscape: every tool visible without scrolling; turning the iPad keeps the drawing in place.
4. Keyboard: F2 opens the list; each tool key, R/G/B…, Alt+W…, Shift+R (red highlighter), ↑/↓, Ctrl+Z/Y, E, Delete, Esc.
5. With the keyboard in Hebrew the same keys still work.
6. H hides the bars; the round button (or H, or Esc) brings them back.
7. Ctrl+C copies the marked-up picture; paste it in WhatsApp or Notes.
8. ⌘V with a screenshot on the clipboard opens it (asks first if something is drawn).
9. Pencil: pressure, hover dot, palm does not draw; fingers pan/zoom after the Pencil touched once.
10. All iPhone checks still hold: open picture / photo / PDF, text fonts, angled rectangle, grips, signature, send.
11. Airplane mode: the app still opens and works. About shows "ZoomX לאייפד", version 1.1, and the credit.
12. Select a step number: ＋/－ make it bigger/smaller (and the + / - keys); its corner grips stand clear of it and resize it;
    dragging the number itself moves it; Undo brings back the old size.

## Fonts and libraries
Text fonts in `fonts/` (Varela Round, Secular One, Suez One, Amatic SC, Karantina) come from Google Fonts under the SIL
Open Font License 1.1 (https://openfontlicense.org). `vendor/` holds pdf.js 3.11.174 (Apache-2.0) and pdf-lib 1.17.1
(MIT), unchanged, with their licenses.

## Development
`npm test` (Node 18+). Browser check: serve the folder (`python -m http.server`) and open `/tests/smoke.html`
(`?select&v14` draws with every tool, grips, text fonts and a signature; `?pdf` and `?pdfrot` open, page, send and read
back a PDF; `?pdfblur` checks that blurred text is gone from the sent PDF; `?pdfrace` checks Send while a page loads and
the angled-rectangle hint; `?textsheet` and `?pad` leave the text window or the signature pad open for a screenshot).
Each prints `SMOKE …` lines to the console and `SMOKE done` at the end, so it can be run in headless Chrome.
`?tablet` checks the iPad parts: keyboard shortcuts, whiteboard/blackboard, hiding the bars, the shortcuts sheet
(add `&keep` to leave it open for a screenshot). Run it at iPad size (820×1180 portrait, 1180×820 landscape).
Bump `CACHE` in `sw.js` on every release (only caches named `zoomx-ipad-*` are touched).
