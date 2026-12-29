# Digital Business Card Maker

Design a visiting card (3.5 × 2 in), preview front and back live, and export it.
Plain HTML, CSS and JavaScript. No build step, no server, no internet needed.

## Run
Unzip the folder and double-click `index.html` (Chrome or Edge recommended).

## Features
- Eight templates: Minimal, Bold, Gradient, Dark, Corporate, Elegant and two college fest designs
- Live debounced preview, five font pairings, colour pickers with WCAG contrast warning
- Logo/photo upload, resized to under 200 KB, circle or rounded clip, size and position controls
- Choose which fields appear; long text shrinks, wraps, then gets an ellipsis
- QR code (vCard or link) generated locally with whole-pixel modules
- Export: front/back PNG (1050 × 600), `.vcf`, A4 print sheet (8 cards, crop marks, optional bleed and cutting guide)
- Share link with a read-only view
- Gallery: open, duplicate, rename, delete (stored in `localStorage`)
- Keyboard accessible, labelled controls, text summary for screen readers

## Folder structure
| Path | Purpose |
|---|---|
| `index.html` | All screens |
| `css/styles.css`, `css/print.css` | Screen and print styles |
| `js/core.js` | Data model, storage, vCard, contrast, share links |
| `js/render.js` | Canvas engine and templates |
| `js/export.js` | PNG, vCard and print sheet |
| `js/app.js` | Form, preview, gallery, shared view |
| `js/extras.js` | Drag editor, card flip, CSV batch |
| `vendor/qrcode.js` | QR library by Kazuhiko Arase (MIT licence) |
| `tests/logic.test.js` | `node tests/logic.test.js` |
| `samples/` | Example PNG exports and print sheet PDF |

## Printing
Click **Print sheet / PDF**, choose *Save as PDF* or a printer, set paper to A4 and scale to **100%**,
and turn on *Background graphics* if colours are missing. A trimmed card measures 88.9 × 50.8 mm.

## Share link limit
The card is stored after `#card=` in the URL. The maximum length is **8000 characters**.
If an uploaded image makes it longer, the image is left out. Hidden fields are not shared.
Links made from a double-clicked file work only on that computer; deploy the site to share with others.

## Deploy
- **Netlify:** drag this folder onto https://app.netlify.com/drop
- **Vercel:** run `npx vercel` inside the folder (framework preset: Other)

## Testing
Software checks were run in headless Chromium. The checks that need real devices are in
[DEVICE-TESTS.md](DEVICE-TESTS.md); fill in your results there.

## Viva questions
**How does text stay inside the card?** `layoutText()` measures with `ctx.measureText()`, reduces the font size
to a minimum, then wraps (breaking long emails), then adds an ellipsis. `stack()` scales a whole block down if it is too tall.

**What is a vCard and how does the QR carry it?** A vCard is a plain-text contact format (`BEGIN:VCARD … END:VCARD`).
The QR code stores that text as bytes, so a phone that scans it can offer to save the contact without internet.

**Why 300 dpi?** It is a common print resolution. 3.5 in × 300 = 1050 px and 2 in × 300 = 600 px.
The canvas is drawn at that size and CSS only scales the preview down, so exports stay sharp.

## Stretch goals
- **Drag-and-drop editor:** drag text blocks and the logo on the front preview, with snapping; arrow buttons for keyboard users
- **Tap to share:** NFC explainer in the export panel (it does not write tags)
- **Animated card:** share links show a card that flips
- **QR with centre logo:** uses error correction level H
- **CSV batch:** up to 100 rows; PNG + `.vcf` zip, print sheets (backs mirrored for long-edge duplex), add to Gallery
- **College fest templates:** Fest: Confetti and Fest: Ticket (use *Company* for the fest name, *Designation* for the role)
