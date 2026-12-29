/* UI: form binding, live preview, gallery, share view. */
'use strict';
(() => {
const $ = id => document.getElementById(id);
const form = $('form');
let cards = App.load();
let card = cards.length ? structuredClone(cards[0]) : App.newCard();

const groups = { d: 'details', c: 'colours', l: 'logo', q: 'qr' };
const target = name => {
  const [a, b] = name.split('.');
  return b ? [card[groups[a]], b] : [card, a];
};

const debounce = (fn, ms) => { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; };
const say = (text, warn) => { $('msg').textContent = text; $('msg').classList.toggle('warn', !!warn); };

/* ---------- form ---------- */
for (const [key, t] of Object.entries(App.TEMPLATES)) form.elements.template.add(new Option(t.label, key));
for (const [key, f] of Object.entries(App.FONTS)) form.elements.font.add(new Option(f.label, key));
for (const [key, label] of App.FIELDS) {
  const l = document.createElement('label');
  l.className = 'inline';
  const box = document.createElement('input');
  box.type = 'checkbox'; box.value = key; box.dataset.visible = '';
  l.append(box, ' ' + label);
  $('visible').append(l);
}

function fillForm() {
  for (const el of form.elements) {
    if (el.dataset.visible !== undefined) el.checked = card.visible.includes(el.value);
    else if (el.name) {
      const [obj, key] = target(el.name);
      if (el.type === 'checkbox') el.checked = obj[key]; else el.value = obj[key];
    }
  }
  $('logoFile').value = '';
  $('logoStatus').textContent = card.logo.dataURL ? 'Image added.' : '';
  $('shareUrl').hidden = true;
}

form.addEventListener('submit', e => e.preventDefault());
form.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'logoFile') return;
  if (el.dataset.visible !== undefined) {
    card.visible = [...form.querySelectorAll('[data-visible]:checked')].map(x => x.value);
  } else if (el.name) {
    const [obj, key] = target(el.name);
    obj[key] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
    if (el.name === 'template') { Object.assign(card.colours, App.TEMPLATES[el.value].colours); card.offsets = {}; fillForm(); }
  }
  refresh();
});

/* ---------- preview ---------- */
async function render() {
  const current = card;
  await App.ready(current);
  if (current !== card) return;
  App.drawCard($('front'), card, 'front');
  App.drawCard($('back'), card, 'back');

  const issues = App.contrastIssues(card);
  $('contrast').classList.toggle('warn', issues.length > 0);
  $('contrast').textContent = issues.length
    ? 'Hard to read: ' + issues.map(i => `${i.label} is ${i.ratio.toFixed(2)}:1`).join('; ') + ' (aim for 4.5:1 or more).'
    : 'Contrast is good.';
  if (issues.length) $('contrast').closest('details').open = true;

  const payload = App.qrPayload(card);
  let qrNote = '';
  if (card.qr.enabled && App.shows(card, 'qr')) {
    if (!payload) qrNote = 'Enter a link or a website to create the QR code.';
    else if (!App.makeQr(payload, card.qr.logo && card.logo.dataURL ? 'H' : 'M')) qrNote = 'Too much data for a QR code. Shorten the details.';
    else if (App.makeQr(payload, card.qr.logo && card.logo.dataURL ? 'H' : 'M').getModuleCount() > 57) qrNote = 'This QR code is dense. Test-scan a printed card, or use Link mode.';
  }
  $('qrStatus').textContent = qrNote;
  $('qrStatus').classList.toggle('warn', !!qrNote);

  const text = App.FIELDS.filter(([k]) => App.val(card, k)).map(([k, l]) => `${l}: ${App.val(card, k)}`).join('. ');
  App.afterRender?.();
  $('summary').textContent = `${App.TEMPLATES[card.template]?.label || 'Minimal'} card. ${text}. ` +
    (card.qr.enabled && App.shows(card, 'qr') && payload ? `QR code on the back contains a ${card.qr.mode === 'link' ? 'link' : 'contact card'}.` : 'No QR code.');
  $('front').setAttribute('aria-label', 'Card front preview. ' + text);
}
const refresh = debounce(render, 150);

/* ---------- logo upload: resize until the data URL is under ~200 KB ---------- */
$('logoFile').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const fail = () => $('logoStatus').textContent = 'That file could not be read as an image.';
  if (!file.type.startsWith('image/')) return fail();
  const reader = new FileReader();
  reader.onerror = fail;
  reader.onload = () => {
    const img = new Image();
    img.onerror = fail;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let max = 500, url;
      do {
        const k = Math.min(1, max / Math.max(img.width || max, img.height || max));
        canvas.width = Math.max(1, Math.round((img.width || max) * k));
        canvas.height = Math.max(1, Math.round((img.height || max) * k));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        url = canvas.toDataURL('image/png');
        max = Math.round(max * 0.8);
      } while (url.length > 200 * 1024 && max > 40);
      card.logo.dataURL = url;
      if (!card.visible.includes('logo')) card.visible.push('logo');
      fillForm();
      $('logoStatus').textContent = `Image added (${Math.round(url.length / 1024)} KB).`;
      render();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
});
$('removeLogo').onclick = () => { card.logo.dataURL = ''; fillForm(); render(); };
$('resetColours').onclick = () => {
  Object.assign(card.colours, App.TEMPLATES[card.template].colours); fillForm(); render();
};

/* ---------- actions ---------- */
$('save').onclick = () => {
  const i = cards.findIndex(c => c.id === card.id);
  const next = cards.slice();
  if (i < 0) next.unshift(structuredClone(card)); else next[i] = structuredClone(card);
  if (!App.store(next)) return say('Could not save: browser storage is full or blocked.', true);
  cards = next;
  say(`Saved “${card.title}”.`);
};
$('newCard').onclick = () => { card = App.newCard(); card.title = 'New card'; fillForm(); render(); say('New card started. Press Save card to keep it.'); };
$('pngFront').onclick = async () => {
  try { await App.downloadPng(card, 'front'); say('Downloaded front PNG.'); }
  catch { say('Could not download front PNG.', true); }
};
$('pngBack').onclick = async () => {
  try { await App.downloadPng(card, 'back'); say('Downloaded back PNG.'); }
  catch { say('Could not download back PNG.', true); }
};
$('vcf').onclick = () => {
  App.downloadVcf(card);
  say('Downloaded contact (.vcf).');
};
$('share').onclick = async () => {
  const { url, droppedLogo, tooLong } = App.encodeShare(card);
  if (tooLong) return say(`The link is longer than ${App.SHARE_LIMIT} characters. Shorten the details.`, true);
  $('shareUrl').value = url; $('shareUrl').hidden = false;
  let copied = false;
  try { await navigator.clipboard.writeText(url); copied = true; }
  catch {
    $('shareUrl').focus(); $('shareUrl').select();
    try { copied = document.execCommand('copy'); } catch { copied = false; }
  }
  say((copied ? 'Link copied.' : 'Copy the link from the box.') +
    (droppedLogo ? ' The image was left out to keep the link short.' : '') +
    (location.protocol === 'file:' ? ' It only opens on this computer until you deploy the site.' : ''));
};
const sheetOptions = () => ({ sides: $('printSide').value, bleed: $('bleed').checked, guide: $('guide').checked });
$('print').onclick = async () => {
  say('Preparing print sheet…');
  await App.buildSheet(card, sheetOptions());
  say('Print sheet ready.');
  window.print();
};
window.addEventListener('beforeprint', () => {       // Ctrl+P also prints the sheet
  if (!$('sheet').childElementCount) App.buildSheet(card, sheetOptions());
});
window.addEventListener('afterprint', () => $('sheet').textContent = '');

/* ---------- gallery ---------- */
function showTab(name) {
  $('view-design').hidden = name !== 'design';
  $('view-gallery').hidden = name !== 'gallery';
  $('view-batch').hidden = name !== 'batch';
  document.querySelectorAll('#tabs button').forEach(b =>
    b.dataset.tab === name ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  if (name === 'gallery') drawGallery();
}
$('tabs').onclick = e => { if (e.target.dataset.tab) showTab(e.target.dataset.tab); };

function drawGallery() {
  const box = $('gallery');
  box.textContent = '';
  if (!cards.length) { box.textContent = 'No saved cards yet. Design one and press Save card.'; return; }
  cards.forEach(saved => {
    const tile = document.createElement('article');
    tile.className = 'tile';
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Preview of ' + saved.title);
    const h = document.createElement('h3');
    h.textContent = saved.title || 'Untitled';
    const row = document.createElement('div');
    row.className = 'buttons';
    const button = (label, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label;
      b.setAttribute('aria-label', `${label} ${saved.title}`);
      b.onclick = fn; row.append(b);
    };
    const commit = next => {
      if (!App.store(next)) return alert('Could not save: browser storage is full or blocked.');
      cards = next; drawGallery();
    };
    button('Open', () => { card = structuredClone(saved); fillForm(); render(); showTab('design'); });
    button('Duplicate', () => commit([{ ...structuredClone(saved), id: App.uid(), title: (saved.title + ' copy').slice(0, 60) }, ...cards]));
    button('Rename', () => {
      const title = prompt('New name for this card', saved.title)?.trim().slice(0, 60);
      if (!title) return;
      if (card.id === saved.id) { card.title = title; fillForm(); }
      commit(cards.map(c => c.id === saved.id ? { ...c, title } : c));
    });
    button('Delete', () => {
      if (confirm(`Delete “${saved.title}”?`)) commit(cards.filter(c => c.id !== saved.id));
    });
    tile.append(canvas, h, row);
    box.append(tile);
    App.ready(saved).then(() => App.drawCard(canvas, saved, 'front'));
  });
}

/* ---------- read-only shared view ---------- */
async function route() {
  const isShare = location.hash.startsWith('#card=');
  $('view-shared').hidden = !isShare;
  $('tabs').hidden = isShare;
  if (!isShare) { showTab('design'); fillForm(); return render(); }
  $('view-design').hidden = $('view-gallery').hidden = $('view-batch').hidden = true;
  const shared = App.decodeShare(location.hash);
  const info = $('sharedText');
  info.textContent = '';
  $('sharedVcf').hidden = !shared;
  document.querySelector('.shared').hidden = !shared;
  if (!shared) { info.textContent = 'This share link is damaged or too long.'; return; }
  await App.ready(shared);
  App.drawCard($('sharedFront'), shared, 'front');
  App.drawCard($('sharedBack'), shared, 'back');
  for (const [k, label] of App.FIELDS) {
    if (!App.val(shared, k)) continue;
    const p = document.createElement('p');
    p.textContent = `${label}: ${App.val(shared, k)}`;
    info.append(p);
  }
  $('sharedVcf').onclick = () => App.downloadVcf(shared);
}
$('makeOwn').onclick = e => { e.preventDefault(); history.pushState(null, '', location.pathname); route(); };
window.addEventListener('hashchange', route);
App.ui = { get card() { return card; }, get cards() { return cards; }, set cards(v) { cards = v; }, render, sheetOptions };
route();
})();
