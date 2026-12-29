/* Shared helpers: data model, storage, vCard, contrast, share links.
   Classic scripts (not ES modules) so index.html also works by double-click. */
'use strict';
const App = window.App = {};

App.CARD = { w: 1050, h: 600 };          // 3.5 x 2 in at 300 dpi
App.KEY = 'card:items';
App.SHARE_LIMIT = 8000;                  // maximum share-link length in characters

App.FIELDS = [
  ['name', 'Name'], ['designation', 'Designation'], ['company', 'Company'], ['tagline', 'Tagline'],
  ['phone', 'Phone'], ['email', 'Email'], ['website', 'Website'], ['address', 'Address'],
  ['linkedin', 'LinkedIn'], ['github', 'GitHub'], ['note', 'Back note'], ['logo', 'Logo / photo'], ['qr', 'QR code']
];

App.FONTS = {
  sans:    { label: 'Clean sans',            head: '"Segoe UI", Roboto, Helvetica, Arial, sans-serif', body: '"Segoe UI", Roboto, Helvetica, Arial, sans-serif' },
  serif:   { label: 'Classic serif',         head: 'Georgia, "Times New Roman", serif', body: 'Georgia, "Times New Roman", serif' },
  editor:  { label: 'Serif heads, sans text', head: 'Georgia, "Times New Roman", serif', body: '"Segoe UI", Roboto, Arial, sans-serif' },
  modern:  { label: 'Geometric heads',       head: '"Century Gothic", "Trebuchet MS", Verdana, sans-serif', body: '"Segoe UI", Roboto, Arial, sans-serif' },
  mono:    { label: 'Developer mono',        head: 'Consolas, "Courier New", monospace', body: 'Consolas, "Courier New", monospace' }
};

App.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

App.newCard = () => ({
  id: App.uid(), title: 'Personal card', template: 'minimal', font: 'sans',
  colours: { bg: '#ffffff', text: '#111827', accent: '#0f766e' },
  logo: { dataURL: '', shape: 'circle', size: 28, x: 94, y: 10 },
  details: {
    name: 'Arjun R', designation: 'Full-Stack Developer', company: 'Freelance',
    tagline: 'I build fast, accessible web apps', phone: '+91 98765 43210', email: 'arjun@example.com',
    website: 'arjun.dev', address: 'Chennai, IN', linkedin: '', github: '', note: 'Scan to save my contact.'
  },
  visible: App.FIELDS.map(f => f[0]),
  offsets: {},                             // dragged text blocks, in card pixels
  qr: { enabled: true, mode: 'vcard', value: '', position: 'right', logo: false }
});

/* Fill in anything missing and reject unexpected values (stored or shared data). */
App.normalise = raw => {
  const W = App.CARD.w;
  const base = App.newCard(), r = raw && typeof raw === 'object' ? raw : {};
  const str = (v, d = '') => typeof v === 'string' ? v : d;
  const num = (v, d, lo, hi) => Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d;
  const hex = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d;
  const c = r.colours || {}, l = r.logo || {}, q = r.qr || {}, d = r.details || {};
  const details = {};
  Object.keys(base.details).forEach(k => details[k] = str(d[k]).slice(0, 120));
  return {
    id: str(r.id) || base.id,
    title: str(r.title, base.title).slice(0, 60),
    template: str(r.template, 'minimal'),
    font: Object.hasOwn(App.FONTS, r.font) ? r.font : 'sans',
    colours: { bg: hex(c.bg, base.colours.bg), text: hex(c.text, base.colours.text), accent: hex(c.accent, base.colours.accent) },
    logo: {
      dataURL: /^data:image\/(png|jpeg|webp);base64,/.test(l.dataURL) ? l.dataURL : '',
      shape: l.shape === 'rounded' ? 'rounded' : 'circle',
      size: num(l.size, 28, 10, 60), x: num(l.x, 94, 0, 100), y: num(l.y, 10, 0, 100)
    },
    details,
    visible: Array.isArray(r.visible) ? r.visible.filter(v => App.FIELDS.some(f => f[0] === v)) : base.visible,
    offsets: Object.fromEntries(['identity', 'contacts', 'company', 'address', 'content']
      .filter(k => r.offsets?.[k]).map(k => [k, { x: num(r.offsets[k].x, 0, -W, W), y: num(r.offsets[k].y, 0, -W, W) }])),
    qr: {
      logo: q.logo === true,
      enabled: q.enabled !== false, mode: q.mode === 'link' ? 'link' : 'vcard',
      value: str(q.value).slice(0, 300), position: str(q.position, 'right')
    }
  };
};

App.shows = (card, key) => card.visible.includes(key);
App.val = (card, key) => App.shows(card, key) ? (card.details[key] || '').trim() : '';

/* ---------- storage ---------- */
App.load = () => {
  try {
    const list = JSON.parse(localStorage.getItem(App.KEY) || '[]');
    return Array.isArray(list) ? list.map(App.normalise) : [];
  } catch { return []; }
};
App.store = list => {
  try { localStorage.setItem(App.KEY, JSON.stringify(list)); return true; }
  catch { return false; }
};

/* ---------- vCard 3.0 ---------- */
App.toVCard = card => {
  const esc = s => String(s ?? '').replace(/([,;\\])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const v = k => esc(App.val(card, k));
  const parts = App.val(card, 'name').split(/\s+/).filter(Boolean);
  const last = parts.length > 1 ? parts.pop() : '';
  const line = (prefix, value) => value ? prefix + value : null;
  return [
    'BEGIN:VCARD', 'VERSION:3.0',
    `N:${esc(last)};${esc(parts.join(' '))};;;`,
    `FN:${v('name') || v('company') || 'Contact'}`,
    line('TITLE:', v('designation')),
    line('ORG:', v('company')),
    line('TEL;TYPE=CELL:', v('phone')),
    line('EMAIL;TYPE=INTERNET:', v('email')),
    line('URL:', v('website')),
    App.val(card, 'address') ? `ADR;TYPE=WORK:;;${v('address')};;;;` : null,
    line('X-SOCIALPROFILE;TYPE=linkedin:', v('linkedin')),
    line('X-SOCIALPROFILE;TYPE=github:', v('github')),
    'END:VCARD'
  ].filter(Boolean).join('\r\n');
};

App.linkFor = card => {
  const raw = (card.qr.value || card.details.website || '').trim();
  if (!raw) return '';
  return /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : 'https://' + raw;
};
App.qrPayload = card => card.qr.mode === 'link' ? App.linkFor(card) : App.toVCard(card);

/* ---------- WCAG contrast ---------- */
App.luminance = hex => {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
App.contrast = (a, b) => {
  const [hi, lo] = [App.luminance(a), App.luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
App.readableOn = bg => App.contrast(bg, '#ffffff') >= App.contrast(bg, '#111111') ? '#ffffff' : '#111111';
App.mix = (a, b, t) => '#' + [1, 3, 5].map(i =>
  Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)
    .toString(16).padStart(2, '0')).join('');

/* ---------- share link: URL-safe base64 of JSON in the #fragment ---------- */
App.encodeShare = card => {
  const details = {};
  Object.keys(card.details).forEach(k => details[k] = App.val(card, k));
  const data = { ...card, id: '', title: 'Shared card', details, logo: { ...card.logo } };
  if (!App.shows(card, 'logo')) data.logo.dataURL = '';
  if (!App.shows(card, 'website') && card.qr.mode !== 'link') data.qr = { ...card.qr, value: '' };
  const pack = obj => {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = ''; bytes.forEach(b => bin += String.fromCharCode(b));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const base = location.href.split('#')[0] + '#card=';
  let url = base + pack(data), droppedLogo = false;
  // A link-mode QR may need the website even if it is hidden on the card.
  if (card.qr.mode === 'link' && !card.qr.value) data.qr = { ...card.qr, value: App.linkFor(card) }, url = base + pack(data);
  if (url.length > App.SHARE_LIMIT && data.logo.dataURL) {
    data.logo.dataURL = ''; droppedLogo = true; url = base + pack(data);
  }
  return { url, droppedLogo, tooLong: url.length > App.SHARE_LIMIT };
};
App.decodeShare = hash => {
  const m = /^#card=([A-Za-z0-9_-]+)$/.exec(hash);
  if (!m || hash.length > App.SHARE_LIMIT + 6) return null;
  try {
    const bin = atob(m[1].replace(/-/g, '+').replace(/_/g, '/'));
    return App.normalise(JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)))));
  } catch { return null; }
};
