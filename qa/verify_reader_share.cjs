const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
(async () => {
  const slot = {};
  const status = {};
  const parts = Object.fromEntries(['title', 'help', 'image'].map((key) => [`[data-share-qr-${key}]`, {}]));
  const qr = { hidden: true, querySelector: (selector) => parts[selector] };
  let click;
  let copied;
  let opened;
  let qrUrl;
  const url = 'https://luxureat.cn/product/?category=caviar#product-zh-beluga';
  const root = { dataset: {}, querySelector: (selector) => selector === '[data-share-ui]' ? slot : qr, addEventListener: (type, handler) => { click = handler; } };
  const context = { URL, location: { href: url }, navigator: { userAgent: 'Desktop', clipboard: { writeText: async (value) => { copied = value; } } }, document: { title: 'Product', currentScript: { src: 'https://luxureat.cn/assets/js/reader-share.js' }, querySelector: () => ({}), querySelectorAll: () => [] }, window: { open: (value) => { opened = value; }, qrcode: () => ({ addData: (value) => { qrUrl = value; }, make() {}, createSvgTag: () => '<svg></svg>' }) }, setTimeout: () => 1, clearTimeout() {} };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync('assets/js/reader-share.js', 'utf8'), context);
  context.window.luxInitReaderShare(root, { querySelector: () => ({ textContent: 'Beluga' }) }, 'zh');
  assert.equal((slot.innerHTML.match(/data-share="/g) || []).length, 4);
  for (const type of ['copy', 'qq', 'weibo', 'wechat']) {
    const button = { dataset: { share: type }, closest: () => ({ querySelector: () => status }) };
    await click({ target: { matches: () => false, closest: (selector) => selector === '[data-share]' ? button : null } });
    if (type === 'qq') assert.equal(new URL(button.href).searchParams.get('url'), url);
  }
  assert.equal(copied, url);
  assert.equal(new URL(opened).searchParams.get('url'), url);
  assert.equal(qrUrl, url);
  assert.equal(qr.hidden, false);
  assert.equal(parts['[data-share-qr-image]'].innerHTML, '<svg></svg>');
  console.log('Shared copy, QQ, Weibo and WeChat actions passed without sending external shares.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
