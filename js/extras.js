/* Stretch goals: drag-and-drop editor, card flip, CSV batch generation. */
'use strict';
(() => {
const $ = id => document.getElementById(id);
const { w: W, h: H } = App.CARD;
const canvas = $('front');
const NAMES = { identity: 'Name block', contacts: 'Contact details', company: 'Company', address: 'Address', content: 'All text', logo: 'Logo' };
let drag = null;

/* ---------- drag editor ---------- */
App.afterRender = () => {
  const select = $('moveItem'), current = select.value;
  select.textContent = '';
  (canvas.layout || []).forEach(b => select.add(new Option(NAMES[b.id], b.id)));
  if ([...select.options].some(o => o.value === current)) select.value = current;
};

/* Snap the block's edges or centre to the margins and card centre, else to a 10 px grid. */
const snap = (pos, size, total) => {
  for (const [point, line] of [[pos + size / 2, total / 2], [pos, 60], [pos + size, total - 60]])
    if (Math.abs(point - line) <= 14) return pos + line - point;
  return Math.round(pos / 10) * 10;
};

function place(box, x, y) {
  const card = App.ui.card;
  if (box.id === 'logo') {
    const pad = 30, pct = (v, total) => Math.round(Math.min(100, Math.max(0, (v - pad) / (total - box.w - pad * 2) * 100)) * 10) / 10;
    card.logo.x = pct(x, W); card.logo.y = pct(y, H);
    document.querySelector('[name="l.x"]').value = card.logo.x;
    document.querySelector('[name="l.y"]').value = card.logo.y;
  } else {
    const off = card.offsets[box.id] || { x: 0, y: 0 };
    card.offsets[box.id] = { x: Math.round(off.x + x - box.x), y: Math.round(off.y + y - box.y) };
  }
  App.drawCard(canvas, card, 'front');
}

const point = e => {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
};
canvas.addEventListener('pointerdown', e => {
  const p = point(e);
  const hit = [...(canvas.layout || [])].reverse().find(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (!hit) return;
  drag = { id: hit.id, dx: p.x - hit.x, dy: p.y - hit.y };
  $('moveItem').value = hit.id;
  canvas.setPointerCapture(e.pointerId);
  e.preventDefault();
});
canvas.addEventListener('pointermove', e => {
  if (!drag) return;
  const box = canvas.layout.find(b => b.id === drag.id), p = point(e);
  if (box) place(box, snap(p.x - drag.dx, box.w, W), snap(p.y - drag.dy, box.h, H));
});
const end = () => { if (drag) { drag = null; App.ui.render(); } };
canvas.addEventListener('pointerup', end);
canvas.addEventListener('pointercancel', end);
/* Stop touch scrolling only while an item is being dragged. */
canvas.addEventListener('touchmove', e => { if (drag) e.preventDefault(); }, { passive: false });

$('nudge').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'resetLayout') {
    const card = App.ui.card;
    card.offsets = {}; card.logo.x = 94; card.logo.y = 10;
    document.querySelector('[name="l.x"]').value = 94;
    document.querySelector('[name="l.y"]').value = 10;
  } else {
    const box = canvas.layout.find(i => i.id === $('moveItem').value);
    if (box) place(box, box.x + +b.dataset.dx, box.y + +b.dataset.dy);
  }
  App.ui.render();
});

/* ---------- card flip on the shared view ---------- */
const flip = () => $('flipBtn').setAttribute('aria-pressed', $('flip').classList.toggle('turned'));
$('flipBtn').onclick = flip;
$('flip').onclick = flip;

/* ---------- CSV batch ---------- */
const COLUMNS = ['name', 'designation', 'company', 'tagline', 'phone', 'email', 'website', 'address', 'linkedin', 'github', 'note'];
const LIMIT = 100;
let batch = [];

App.parseCsv = text => {
  const rows = [[]];
  let value = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') value += ch;
      else if (text[i + 1] === '"') { value += '"'; i++; }
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { rows.at(-1).push(value); value = ''; }
    else if (ch === '\n') { rows.at(-1).push(value); value = ''; rows.push([]); }
    else if (ch !== '\r') value += ch;
  }
  rows.at(-1).push(value);
  return rows.filter(r => r.some(v => v.trim()));
};

$('csvSample').onclick = () => App.download(new Blob([
  COLUMNS.join(',') + '\r\n' +
  'Priya S,Event Coordinator,Tech Fest 2027,Code. Create. Celebrate.,+91 90000 00001,priya@example.com,example.com,"Chennai, IN",,,Scan to save my contact.\r\n' +
  'Rahul K,Volunteer Lead,Tech Fest 2027,Code. Create. Celebrate.,+91 90000 00002,rahul@example.com,example.com,"Chennai, IN",,,Scan to save my contact.\r\n'
], { type: 'text/csv' }), 'employees-sample.csv');

$('csvFile').addEventListener('change', async e => {
  const file = e.target.files[0];
  if (!file) return;
  batch = [];
  $('batchList').textContent = '';
  $('batchActions').hidden = true;
  const [head, ...rows] = App.parseCsv(await file.text());
  const keys = (head || []).map(h => h.trim().toLowerCase());
  if (!keys.includes('name')) return $('batchMsg').textContent = 'The first row must be a header that includes "name".';
  const base = App.ui.card;
  batch = rows.slice(0, LIMIT).map(row => {
    const card = structuredClone(base);
    card.id = App.uid();
    COLUMNS.forEach(k => card.details[k] = (row[keys.indexOf(k)] || '').trim().slice(0, 120));
    card.title = card.details.name || 'Unnamed';
    card.qr.value = '';
    return card;
  }).filter(c => c.details.name);
  $('batchMsg').textContent = `${batch.length} cards created.` + (rows.length > LIMIT ? ` Only the first ${LIMIT} rows were used.` : '');
  $('batchActions').hidden = !batch.length;
  for (const card of batch) {
    await App.ready(card);
    const c = document.createElement('canvas');
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', 'Card for ' + card.title);
    App.drawCard(c, card);
    const tile = document.createElement('article');
    tile.className = 'tile';
    tile.append(c);
    $('batchList').append(tile);
  }
});

/* Minimal ZIP writer (stored, no compression: PNGs are already compressed). */
const TABLE = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc32 = bytes => (bytes.reduce((c, b) => TABLE[(c ^ b) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
App.zip = files => {
  const parts = [], central = [];
  let offset = 0;
  const record = fields => {
    const out = [];
    for (const [value, size] of fields) for (let i = 0; i < size; i++) out.push((value >>> (8 * i)) & 255);
    return new Uint8Array(out);
  };
  for (const { name, data } of files) {
    const n = new TextEncoder().encode(name);
    const common = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x21, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [n.length, 2], [0, 2]];
    const local = record([[0x04034b50, 4], ...common]);
    parts.push(local, n, data);
    central.push(record([[0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]), n);
    offset += local.length + n.length + data.length;
  }
  const size = central.reduce((s, p) => s + p.length, 0);
  const end = record([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [offset, 4], [0, 2]]);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
};

$('batchZip').onclick = async () => {
  $('batchMsg').textContent = 'Preparing the zip…';
  const files = [];
  for (const [i, card] of batch.entries()) {
    const prefix = `${String(i + 1).padStart(3, '0')}-${App.fileName(card)}`;
    for (const side of ['front', 'back']) {
      const c = App.drawCard(document.createElement('canvas'), card, side);
      const blob = await new Promise(done => c.toBlob(done, 'image/png'));
      files.push({ name: `${prefix}-${side}.png`, data: new Uint8Array(await blob.arrayBuffer()) });
    }
    files.push({ name: `${prefix}.vcf`, data: new TextEncoder().encode(App.toVCard(card) + '\r\n') });
  }
  App.download(App.zip(files), 'business-cards.zip');
  $('batchMsg').textContent = `Zip with ${batch.length} cards downloaded.`;
};
$('batchPrint').onclick = async () => {
  await App.buildSheet(batch, App.ui.sheetOptions());
  window.print();
};
$('batchSave').onclick = () => {
  const next = [...structuredClone(batch), ...App.ui.cards.filter(c => !batch.some(b => b.id === c.id))];
  if (!App.store(next)) return $('batchMsg').textContent = 'Not saved: browser storage is full. Remove the logo or use fewer rows.';
  App.ui.cards = next;
  $('batchMsg').textContent = `${batch.length} cards added to the Gallery.`;
};
})();
