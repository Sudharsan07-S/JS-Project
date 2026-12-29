// Run with:  node tests/logic.test.js
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ctx = { window: {}, TextEncoder, TextDecoder, btoa, atob, location: { href: 'https://example.com/' } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/core.js'), 'utf8') + ';this.App = App', ctx);
const { App } = ctx;

const card = App.newCard();
card.details.address = 'No. 1; Main Road,\nChennai';
assert.ok(App.toVCard(card).includes('ADR;TYPE=WORK:;;No. 1\\; Main Road\\,\\nChennai;;;;'), 'vCard escaping');

card.visible = card.visible.filter(k => k !== 'phone');
assert.ok(!App.toVCard(card).includes('TEL'), 'hidden fields stay out of the vCard');

assert.strictEqual(App.contrast('#000000', '#ffffff').toFixed(0), '21');
assert.ok(App.contrast('#ffffff', '#ffff00') < 4.5, 'white on yellow is flagged');

const { url } = App.encodeShare(card);
const back = App.decodeShare(url.slice(url.indexOf('#')));
assert.strictEqual(back.details.name, 'Arjun R');
assert.strictEqual(back.details.phone, '', 'hidden fields are not shared');
assert.strictEqual(App.decodeShare('#card=%%%'), null);
console.log('All tests passed');
