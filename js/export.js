/* Downloads (PNG, .vcf) and the A4 print sheet. */
'use strict';
(() => {
App.fileName = card => (card.details.name || card.title || 'card').trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'card';

const download = App.download = (blob, name) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

App.downloadPng = async (card, side) => {
  await App.ready(card);
  const canvas = App.drawCard(document.createElement('canvas'), card, side);   // 1050 x 600
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not create PNG.');
  download(blob, `${App.fileName(card)}-${side}.png`);
};

App.downloadVcf = card =>
  download(new Blob([App.toVCard(card) + '\r\n'], { type: 'text/vcard;charset=utf-8' }), App.fileName(card) + '.vcf');

/* A4 sheet: 2 columns x 4 rows of 88.9 x 50.8 mm cards with crop marks. */
App.buildSheet = async (input, { sides = 'oneside', bleed = true, guide = false } = {}) => {
  const list = [].concat(input), batch = list.length > 1;
  await Promise.all(list.map(App.ready));
  const sheet = document.getElementById('sheet');
  sheet.textContent = '';
  const CW = 88.9, CH = 50.8, B = bleed ? 3 : 0, BPX = bleed ? 35 : 0;
  const cellW = CW + 2 * B, cellH = CH + 2 * B;
  const left = (210 - 2 * cellW) / 2, top = (297 - 4 * cellH) / 2;
  const add = (parent, tag, cls, style) => {
    const el = document.createElement(tag);
    el.className = cls;
    Object.assign(el.style, style);
    parent.append(el);
    return el;
  };
  const mm = v => v + 'mm';
  const images = [];
  const cache = new Map();
  const source = (card, side) => {
    const key = card.id + side;
    if (!cache.has(key)) cache.set(key, App.drawCard(document.createElement('canvas'), card, side, BPX).toDataURL('image/png'));
    return cache.get(key);
  };
  const addMarks = (page, label) => {
    // Crop marks sit in the margins, in line with every trim edge.
    const len = Math.min(8, left - 2, top - 2);
    for (let col = 0; col < 2; col++) for (const x of [left + col * cellW + B, left + col * cellW + B + CW])
      for (const y of [top - len - 1, top + 4 * cellH + 1])
        add(page, 'div', 'mark', { left: mm(x - 0.1), top: mm(y), width: '0.2mm', height: mm(len) });
    for (let row = 0; row < 4; row++) for (const y of [top + row * cellH + B, top + row * cellH + B + CH])
      for (const x of [left - len - 1, left + 2 * cellW + 1])
        add(page, 'div', 'mark', { left: mm(x), top: mm(y - 0.1), width: mm(len), height: '0.2mm' });
    add(page, 'div', 'note', {}).textContent = `${label} · Print at 100% (actual size) · Cut along the crop marks`;
  };
  if (sides === 'oneside') {
    // One-sided sheet: front on the left column, back (with QR code) on the right column.
    for (let start = 0; start < list.length; start += batch ? 4 : 1) {
      const page = add(sheet, 'div', 'page', {});
      for (let row = 0; row < 4; row++) {
        const card = batch ? list[start + row] : list[0];
        if (!card) continue;
        for (let col = 0; col < 2; col++) {
          const x = left + col * cellW, y = top + row * cellH;
          const side = col === 0 ? 'front' : 'back';
          const img = add(page, 'img', '', { left: mm(x), top: mm(y), width: mm(cellW), height: mm(cellH) });
          img.alt = ''; img.src = source(card, side); images.push(img.decode().catch(() => {}));
          if (guide) add(page, 'div', 'cut', { left: mm(x + B), top: mm(y + B), width: mm(CW), height: mm(CH), boxSizing: 'border-box' });
        }
      }
      addMarks(page, 'FRONT & BACK');
      if (!batch) break;
    }
  } else {
    for (let start = 0; start < list.length; start += batch ? 8 : 1)
    for (const side of sides === 'both' ? ['front', 'back'] : [sides]) {
      const page = add(sheet, 'div', 'page', {});
      for (let row = 0; row < 4; row++) for (let col = 0; col < 2; col++) {
        const x = left + col * cellW, y = top + row * cellH;
        // Backs are mirrored left to right so they line up when printed double-sided (long edge).
        const card = batch ? list[start + row * 2 + (side === 'back' ? 1 - col : col)] : list[0];
        if (!card) continue;
        const img = add(page, 'img', '', { left: mm(x), top: mm(y), width: mm(cellW), height: mm(cellH) });
        img.alt = ''; img.src = source(card, side); images.push(img.decode().catch(() => {}));
        if (guide) add(page, 'div', 'cut', { left: mm(x + B), top: mm(y + B), width: mm(CW), height: mm(CH), boxSizing: 'border-box' });
      }
      addMarks(page, side.toUpperCase());
    }
  }
  await Promise.all(images);
};
})();
