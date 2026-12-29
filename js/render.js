/* Canvas drawing engine: text fitting, logo clipping, QR, six templates. */
'use strict';
(() => {
const { w: W, h: H } = App.CARD;
const images = new Map();
let offsets = {}, boxes = [];              // text block positions for the drag editor

/* Decode an image once; drawing is synchronous afterwards. */
App.ready = card => {
  const url = card.logo.dataURL;
  if (!url || images.has(url)) return Promise.resolve();
  return new Promise(done => {
    const img = new Image();
    img.onload = () => { images.set(url, img); done(); };
    img.onerror = done;
    img.src = url;
  });
};

const setFont = (ctx, size, weight, family) => ctx.font = `${weight} ${size}px ${family}`;

/* Shrink to fit, then wrap (up to maxLines), then add an ellipsis. */
App.layoutText = (ctx, text, { maxW, size, min = 20, weight = 400, family, maxLines = 2 }) => {
  let s = size;
  setFont(ctx, s, weight, family);
  while (s > min && ctx.measureText(text).width > maxW) setFont(ctx, s -= 1, weight, family);
  if (ctx.measureText(text).width <= maxW) return { size: s, lines: [text] };
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width <= maxW) { line = test; continue; }
    if (line) lines.push(line);
    line = '';
    for (const ch of word) {               // break very long words and emails
      if (ctx.measureText(line + ch).width > maxW && line) { lines.push(line); line = ''; }
      line += ch;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
    lines.length = maxLines;
    lines[maxLines - 1] = last + '…';
  }
  return { size: s, lines };
};

/* Stack text blocks inside a box. Everything scales down together until it fits. */
function stack(ctx, blocks, box, { align = 'left', valign = 'top', avoid, id } = {}) {
  blocks = blocks.filter(b => b.text);
  let scale = 1, rows, total;
  const measure = () => {
    rows = []; total = 0;
    blocks.forEach((b, i) => {
      const gap = i ? (b.gap || 8) * scale : 0;
      const size = Math.round(b.size * scale);
      const height = n => n * size * 1.22;
      let y0 = box.y + total + gap, x = box.x, maxW = box.w;
      // keep clear of the logo
      if (avoid && y0 < avoid.y + avoid.s + 8 && y0 + height(2) > avoid.y - 8) {
        const left = avoid.x - 16, right = avoid.x + avoid.s + 16;
        if (align === 'center') {
          const mid = box.x + box.w / 2;
          const half = avoid.x + avoid.s / 2 > mid ? left - mid : mid - right;
          if (half > 100) { maxW = Math.min(maxW, half * 2); x = mid - maxW / 2; }
        } else if (avoid.x + avoid.s / 2 > box.x + box.w / 2) {
          if (left - box.x > 200) maxW = Math.min(maxW, left - box.x);
        } else if (box.x + box.w - right > 200) {
          x = Math.max(x, right); maxW = box.x + box.w - x;
        }
      }
      const fit = App.layoutText(ctx, b.text, { ...b, size, maxW, min: Math.min(size, Math.round((b.min || 20) * scale)) });
      rows.push({ ...b, ...fit, x, maxW, gap });
      total += gap + fit.lines.length * fit.size * 1.22;
    });
  };
  measure();
  while (total > box.h && scale > 0.5) { scale -= 0.05; measure(); }

  let y = box.y + (valign === 'middle' ? (box.h - total) / 2 : valign === 'bottom' ? box.h - total : 0);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = align;

  // Apply the drag offset, keeping the whole block inside the trim line.
  let dx = 0, dy = 0;
  if (id && rows.length) {
    let l = W, rt = 0;
    for (const r of rows) {
      setFont(ctx, r.size, r.weight || 400, r.family);
      const w = Math.max(...r.lines.map(t => ctx.measureText(t).width));
      const left = align === 'center' ? r.x + (r.maxW - w) / 2 : align === 'right' ? r.x + r.maxW - w : r.x;
      l = Math.min(l, left); rt = Math.max(rt, left + w);
    }
    const off = offsets[id] || { x: 0, y: 0 };
    const clamp = (v, lo, hi) => Math.min(Math.max(hi, 0), Math.max(Math.min(lo, 0), v));
    dx = clamp(off.x, 10 - l, W - 10 - rt);
    dy = clamp(off.y, 10 - y, H - 10 - (y + total));
    boxes.push({ id, x: l + dx, y: y + dy, w: rt - l, h: total });
  }
  ctx.save();
  ctx.translate(dx, dy);
  for (const r of rows) {
    y += r.gap;
    setFont(ctx, r.size, r.weight || 400, r.family);
    ctx.fillStyle = r.colour;
    const x = align === 'center' ? r.x + r.maxW / 2 : align === 'right' ? r.x + r.maxW : r.x;
    for (const line of r.lines) {
      ctx.fillText(line, x, y + r.size * 0.95);
      y += r.size * 1.22;
    }
  }
  ctx.restore();
  ctx.textAlign = 'left';
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
const rect = (ctx, colour, x, y, w, h) => { ctx.fillStyle = colour; ctx.fillRect(x, y, w, h); };

function logoRect(card) {
  if (!App.shows(card, 'logo') || !images.has(card.logo.dataURL)) return null;
  const s = Math.round(card.logo.size / 100 * H), pad = 30;
  return { s, x: Math.round(pad + card.logo.x / 100 * (W - s - pad * 2)), y: Math.round(pad + card.logo.y / 100 * (H - s - pad * 2)) };
}
function drawLogo(ctx, card, r) {
  if (!r) return;
  const img = images.get(card.logo.dataURL), crop = Math.min(img.width, img.height);
  ctx.save();
  if (card.logo.shape === 'circle') { ctx.beginPath(); ctx.arc(r.x + r.s / 2, r.y + r.s / 2, r.s / 2, 0, Math.PI * 2); }
  else roundRect(ctx, r.x, r.y, r.s, r.s, r.s * 0.18);
  ctx.clip();
  ctx.drawImage(img, (img.width - crop) / 2, (img.height - crop) / 2, crop, crop, r.x, r.y, r.s, r.s);
  ctx.restore();
}

/* QR with a whole number of pixels per module and a 4-module quiet zone. */
App.makeQr = (text, level = 'M') => {
  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
  try { const q = qrcode(0, level); q.addData(text, 'Byte'); q.make(); return q; }
  catch { return null; }                  // payload too long
};
function drawQr(ctx, qr, x, y, box, logo) {
  const n = qr.getModuleCount(), m = Math.max(1, Math.floor(box / (n + 8))), size = m * (n + 8);
  const ox = Math.round(x + (box - size) / 2), oy = Math.round(y + (box - size) / 2);
  rect(ctx, '#ffffff', ox, oy, size, size);
  ctx.fillStyle = '#000000';
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (qr.isDark(r, c)) ctx.fillRect(ox + (c + 4) * m, oy + (r + 4) * m, m, m);
  if (!logo) return;
  // Centre logo: about a fifth of the width, well within level H error correction.
  const k = Math.floor(n * 0.2) | 1, side = k * m, lx = ox + (size - side) / 2, ly = oy + (size - side) / 2;
  rect(ctx, '#ffffff', lx - m, ly - m, side + 2 * m, side + 2 * m);
  const crop = Math.min(logo.width, logo.height);
  ctx.drawImage(logo, (logo.width - crop) / 2, (logo.height - crop) / 2, crop, crop, lx, ly, side, side);
}

/* ---------- templates ----------
   Each one defines default colours, a background and the layout of the front.
   B is the bleed in pixels, so edge artwork extends past the trim line. */
const contacts = (c, colour, family, size = 29) =>
  ['phone', 'email', 'website', 'address', 'linkedin', 'github'].map((k, i) => ({
    text: App.val(c, k), size, min: 22, family, colour, gap: i ? 3 : 8, maxLines: 2
  }));
const identity = (c, f, main, accent, size = 62) => [
  { text: App.val(c, 'name'), size, min: 34, weight: 700, family: f.head, colour: main },
  { text: App.val(c, 'designation'), size: 31, weight: 600, family: f.body, colour: accent },
  { text: App.val(c, 'company'), size: 29, family: f.body, colour: main }
];

App.TEMPLATES = {
  minimal: {
    label: 'Minimal', colours: { bg: '#ffffff', text: '#111827', accent: '#0f766e' },
    background(ctx, col, B) { rect(ctx, col.bg, -B, -B, W + 2 * B, H + 2 * B); rect(ctx, col.accent, 70, 70, 90, 8); },
    front(ctx, c, f, col, avoid) {
      stack(ctx, identity(c, f, col.text, col.accent), { x: 70, y: 104, w: 910, h: 220 }, { avoid, id: 'identity' });
      stack(ctx, contacts(c, col.text, f.body), { x: 70, y: 340, w: 910, h: 214 }, { valign: 'bottom', avoid, id: 'contacts' });
    }
  },
  bold: {
    label: 'Bold', colours: { bg: '#111111', text: '#ffffff', accent: '#facc15' },
    background(ctx, col, B) { rect(ctx, col.bg, -B, -B, W + 2 * B, H + 2 * B); rect(ctx, col.accent, -B, -B, W + 2 * B, 300 + B); },
    front(ctx, c, f, col, avoid) {
      const on = App.readableOn(col.accent);
      stack(ctx, [{ ...identity(c, f, on, on, 82)[0], maxLines: 2 }, identity(c, f, on, on)[1]],
        { x: 60, y: 35, w: 930, h: 240 }, { valign: 'bottom', avoid, id: 'identity' });
      stack(ctx, [{ text: App.val(c, 'company'), size: 34, weight: 700, family: f.head, colour: col.accent }, ...contacts(c, col.text, f.body)],
        { x: 60, y: 318, w: 930, h: 252 }, { valign: 'middle', avoid, id: 'contacts' });
    }
  },
  gradient: {
    label: 'Gradient', colours: { bg: '#312e81', text: '#ffffff', accent: '#9d174d' },
    background(ctx, col, B) {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, col.bg); g.addColorStop(1, col.accent);
      rect(ctx, g, -B, -B, W + 2 * B, H + 2 * B);
    },
    front(ctx, c, f, col, avoid) {
      stack(ctx, identity(c, f, col.text, col.text, 68), { x: 75, y: 65, w: 900, h: 225 }, { avoid, id: 'identity' });
      rect(ctx, col.text, 75, 312, 120, 4);
      stack(ctx, contacts(c, col.text, f.body), { x: 75, y: 335, w: 900, h: 220 }, { valign: 'bottom', avoid, id: 'contacts' });
    }
  },
  dark: {
    label: 'Dark', colours: { bg: '#0b1020', text: '#ffffff', accent: '#06b6d4' },
    background(ctx, col, B) { rect(ctx, col.bg, -B, -B, W + 2 * B, H + 2 * B); rect(ctx, col.accent, -B, -B, 26 + B, H + 2 * B); },
    front(ctx, c, f, col, avoid) {
      stack(ctx, identity(c, f, col.text, col.accent, 64), { x: 80, y: 60, w: 900, h: 240 }, { avoid, id: 'identity' });
      stack(ctx, contacts(c, col.text, f.body), { x: 80, y: 320, w: 900, h: 232 }, { valign: 'bottom', avoid, id: 'contacts' });
    }
  },
  corporate: {
    label: 'Corporate', colours: { bg: '#f8fafc', text: '#0f172a', accent: '#1d4ed8' },
    background(ctx, col, B) { rect(ctx, col.bg, -B, -B, W + 2 * B, H + 2 * B); rect(ctx, col.accent, -B, 450, W + 2 * B, 150 + B); },
    front(ctx, c, f, col, avoid) {
      stack(ctx, [{ text: App.val(c, 'company'), size: 38, weight: 700, family: f.head, colour: col.accent }],
        { x: 60, y: 40, w: 930, h: 65 }, { avoid, id: 'company' });
      stack(ctx, identity(c, f, col.text, col.accent, 52).slice(0, 2), { x: 60, y: 135, w: 390, h: 285 }, { valign: 'middle', avoid, id: 'identity' });
      stack(ctx, contacts(c, col.text, f.body, 27).slice(0, 3).concat(contacts(c, col.text, f.body, 27).slice(4)),
        { x: 480, y: 135, w: 530, h: 285 }, { valign: 'middle', avoid, id: 'contacts' });
      stack(ctx, [{ text: App.val(c, 'address'), size: 28, family: f.body, colour: App.readableOn(col.accent) }],
        { x: 60, y: 470, w: 930, h: 100 }, { valign: 'middle', avoid, id: 'address' });
    }
  },
  elegant: {
    label: 'Elegant', colours: { bg: '#fbf6ec', text: '#2b2118', accent: '#8a5a12' },
    background(ctx, col, B) {
      rect(ctx, col.bg, -B, -B, W + 2 * B, H + 2 * B);
      ctx.strokeStyle = col.accent; ctx.lineWidth = 4; ctx.strokeRect(32, 32, W - 64, H - 64);
    },
    front(ctx, c, f, col, avoid) {
      stack(ctx, [...identity(c, f, col.text, col.accent, 58), ...contacts(c, col.text, f.body, 24)],
        { x: 75, y: 55, w: 900, h: 490 }, { align: 'center', valign: 'middle', avoid, id: 'content' });
    }
  },
  festConfetti: {
    label: 'Fest: Confetti', colours: { bg: '#1e1144', text: '#ffffff', accent: '#fbbf24' },
    background(ctx, col, B) {
      rect(ctx, col.bg, -B, -B, W + 2 * B, H + 2 * B);
      const paint = [col.accent, '#f472b6', '#38bdf8', '#4ade80'];
      for (let i = 0; i < 46; i++) {           // fixed pattern along the top and bottom edges
        ctx.fillStyle = paint[i % 4];
        ctx.beginPath();
        ctx.arc((i * 137) % (W + 2 * B) - B, i % 2 ? 6 + (i * 7) % 26 : H - 6 - (i * 11) % 26, 6 + i % 5, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    front(ctx, c, f, col, avoid) {
      stack(ctx, [{ text: App.val(c, 'company').toUpperCase(), size: 36, weight: 700, family: f.head, colour: col.accent }],
        { x: 65, y: 55, w: 920, h: 90 }, { avoid, id: 'company' });
      stack(ctx, identity(c, f, col.text, col.accent, 60).slice(0, 2), { x: 65, y: 160, w: 920, h: 150 }, { avoid, id: 'identity' });
      stack(ctx, contacts(c, col.text, f.body, 27), { x: 65, y: 325, w: 920, h: 220 }, { valign: 'bottom', avoid, id: 'contacts' });
    }
  },
  festTicket: {
    label: 'Fest: Ticket', colours: { bg: '#fff7ed', text: '#1c1917', accent: '#c2410c' },
    background(ctx, col, B) {
      rect(ctx, col.bg, -B, -B, W + 2 * B, H + 2 * B);
      rect(ctx, col.accent, -B, -B, W + 2 * B, 140 + B);
      ctx.strokeStyle = col.accent; ctx.lineWidth = 3; ctx.setLineDash([14, 10]);
      ctx.beginPath(); ctx.moveTo(-B, 165); ctx.lineTo(W + B, 165); ctx.stroke(); ctx.setLineDash([]);
    },
    front(ctx, c, f, col, avoid) {
      stack(ctx, [{ text: App.val(c, 'company').toUpperCase(), size: 46, weight: 700, family: f.head, colour: App.readableOn(col.accent) }],
        { x: 60, y: 15, w: 930, h: 110 }, { valign: 'middle', avoid, id: 'company' });
      stack(ctx, identity(c, f, col.text, col.accent, 56).slice(0, 2), { x: 60, y: 190, w: 930, h: 135 }, { avoid, id: 'identity' });
      stack(ctx, contacts(c, col.text, f.body, 27), { x: 60, y: 340, w: 930, h: 225 }, { valign: 'bottom', avoid, id: 'contacts' });
    }
  }
};

const template = card => App.TEMPLATES[card.template] || App.TEMPLATES.minimal;

/* Back: QR in the chosen position, text in the space that is left. */
function drawBack(ctx, card, f, col) {
  const tagline = App.val(card, 'tagline'), note = App.val(card, 'note');
  const on = col.text;
  const texts = [
    { text: tagline, size: 46, min: 28, weight: 700, family: f.head, colour: on, maxLines: 4 },
    { text: note, size: 29, family: f.body, colour: on, gap: 26, maxLines: 4 }
  ];
  const payload = App.shows(card, 'qr') && card.qr.enabled ? App.qrPayload(card) : '';
  const centre = card.qr.logo ? images.get(card.logo.dataURL) : null;
  const qr = payload ? App.makeQr(payload, centre ? 'H' : 'M') : null;
  if (!qr) return stack(ctx, texts, { x: 90, y: 80, w: 870, h: 440 }, { align: 'center', valign: 'middle' });

  const pos = card.qr.position;
  if (pos === 'center') {
    drawQr(ctx, qr, 335, 45, 380, centre);
    return stack(ctx, texts.map(t => ({ ...t, size: t.size * 0.75, gap: 8, maxLines: 2 })),
      { x: 70, y: 440, w: 910, h: 120 }, { align: 'center', valign: 'middle' });
  }
  const box = 420, m = 55;
  const left = pos.endsWith('left');
  const x = left ? m : W - m - box;
  const y = pos.startsWith('top') ? m : pos.startsWith('bottom') ? H - m - box : (H - box) / 2;
  drawQr(ctx, qr, x, y, box, centre);
  stack(ctx, texts, { x: left ? x + box + 40 : 65, y: 65, w: W - box - m - 105, h: 470 }, { valign: 'middle' });
}

/* Back background: template colours, without front-only panels. */
function backBackground(ctx, card, col, B) {
  if (card.template === 'gradient') return template(card).background(ctx, col, B);
  rect(ctx, col.bg, -B, -B, W + 2 * B, H + 2 * B);
  rect(ctx, col.accent, -B, H - 18, W + 2 * B, 18 + B);
}

/* Draw one side at full 300 dpi resolution. CSS only scales the preview down. */
App.drawCard = (canvas, card, side = 'front', bleed = 0) => {
  canvas.width = W + bleed * 2;
  canvas.height = H + bleed * 2;
  const ctx = canvas.getContext('2d');
  ctx.translate(bleed, bleed);
  const f = App.FONTS[card.font], col = card.colours;
  if (side === 'back') { backBackground(ctx, card, col, bleed); drawBack(ctx, card, f, col); }
  else {
    const logo = logoRect(card);
    offsets = card.offsets || {};
    boxes = [];
    template(card).background(ctx, col, bleed);
    template(card).front(ctx, card, f, col, logo);
    drawLogo(ctx, card, logo);
    canvas.layout = [...boxes, ...(logo ? [{ id: 'logo', x: logo.x, y: logo.y, w: logo.s, h: logo.s }] : [])];
  }
  return canvas;
};

/* Colour pairs that actually carry text in each template. */
App.contrastIssues = card => {
  const { bg, text, accent } = card.colours;
  const pairs = [['Text on background', text, bg]];
  if (card.template === 'gradient') pairs.push(['Text on gradient end', text, accent], ['Text on gradient middle', text, App.mix(bg, accent, 0.5)]);
  else pairs.push(['Accent text on background', accent, bg]);
  return pairs.map(([label, a, b]) => ({ label, ratio: App.contrast(a, b) })).filter(p => p.ratio < 4.5);
};
})();
