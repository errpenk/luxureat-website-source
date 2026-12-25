const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/welcome.js', 'utf8');
const code = source.slice(source.indexOf('function luxFirstVisit()'), source.indexOf('function luxWelcomeContact'));
const origin = 'https://example.test';
function tab(blocked = false) {
  const values = new Map();
  return (type = 'navigate', referrer = '') => vm.runInNewContext(code + '\nluxFirstVisit()', {
    document: {referrer}, location: {origin}, performance: {getEntriesByType: () => [{type}]},
    sessionStorage: {
      getItem(key) { if (blocked) throw Error('Disabled'); return values.get(key); },
      setItem(key, value) { values.set(key, value); }
    }
  });
}
const visit = tab();
assert.equal(visit(), true);
assert.equal(visit('reload'), false);
assert.equal(visit('navigate', origin + '/'), false);
assert.equal(visit(), false);
assert.equal(tab()(), true);
for (const blocked of [true, false]) {
  assert.equal(tab(blocked)('reload'), false);
  assert.equal(tab(blocked)('back_forward'), false);
  assert.equal(tab(blocked)('navigate', origin + '/page/'), false);
  assert.equal(tab(blocked)('navigate', 'https://other.test/'), true);
}
const active = vm.runInNewContext(code + '\nluxWelcomeActive');
const dates = {start: '2030-12-01T00:00:00+08:00', end: '2031-01-03T00:00:00+08:00'};
const start = Date.parse('2030-11-30T16:00:00Z'), end = Date.parse('2031-01-02T16:00:00Z');
assert.equal(active(dates, start - 1), false);
assert.equal(active(dates, start), true);
assert.equal(active(dates, end - 1), true);
assert.equal(active(dates, end), false);
assert.equal(active({}, start), false);
console.log('PASS welcome time zone, cutoff, first visit, reload, history, internal links and blocked storage.');

// Run the actual inline entry without core.js or a parsed body.
function prepare({visited = false, now = start, valid = true, mobile = false, productPhone = false} = {}) {
  const hints = [], listeners = {}, image = {getAttribute: () => '/test.jpg', srcset: '/test.jpg 800w', sizes: '400px'};
  const slot = new EventTarget();
  slot.matches = mobile;
  if (mobile) Object.assign(image, {dataset:{welcomeMobile:'/mobile.webp'}, addEventListener:(type, cb) => {listeners[type] = cb;}});
  const card = { dataset: dates, querySelector: key => key === 'img[src]' ? image : true,
    querySelectorAll: () => valid ? [{}, {}] : [] };
  const classes = new Set();
  const document = {documentElement:{classList:{add:name=>classes.add(name), remove:name=>classes.delete(name)}},referrer:'', head:{append: hint => hints.push(hint)},
    createElement: tag => tag === 'template' ? {content:{querySelector: () => card}} : {},
    addEventListener: (type, cb) => {listeners[type] = cb;}};
  vm.runInNewContext(source, {
    document, location:{origin}, performance:{getEntriesByType: () => [{type:'navigate'}]},
    sessionStorage:{getItem: () => visited, setItem() {}},
    matchMedia:()=>slot, window:{luxAfterProductHero: productPhone ? () => {} : undefined, addEventListener:(type, cb)=>{ listeners[type] = cb; }, LUXUREAT_SHARED:{welcomeHtml:'fixture'}, HTMLDialogElement:{prototype:{showModal(){}}}},
    Date:{now: () => now, parse:Date.parse}
  });
  return {hints, listeners, image, slot, classes};
}
const early = prepare();
assert.equal(early.hints.length, 1);
assert(early.classes.has('lux-welcome-pending'));
early.listeners.scroll();
assert.equal(early.classes.size, 0);
assert.equal(early.hints[0].rel, 'preload');
assert.equal(early.hints[0].fetchPriority, 'high');
assert.equal(early.hints[0].imageSrcset, early.image.srcset);
assert.equal(early.hints[0].imageSizes, early.image.sizes);
assert.equal(early.image.loading, 'eager');
assert.equal(typeof early.listeners.readystatechange, 'function');
for (const options of [{visited:true},{now:end},{now:start-1},{valid:false}]) {
  const skipped = prepare(options);
  assert.equal(skipped.hints.length, 0);
  assert.equal(skipped.classes.size, 0);
  assert.equal(skipped.listeners.readystatechange, undefined);
}
console.log('PASS welcome image preload runs before core only for eligible visits.');

const listing = prepare({mobile:true, productPhone:true});
assert.equal(listing.hints[0].fetchPriority, 'auto');
assert.equal(listing.image.fetchPriority, 'auto');
assert.equal(listing.image.loading, 'eager');
const phone = prepare({mobile:true});
assert.equal(phone.hints[0].imageSrcset, '/mobile.webp');
assert.equal(phone.image.srcset, phone.hints[0].imageSrcset);
phone.slot.matches = false;
phone.slot.dispatchEvent(new Event('change'));
assert.equal(phone.image.srcset, '/test.jpg 800w');
phone.slot.matches = true;
phone.slot.dispatchEvent(new Event('change'));
assert.equal(phone.image.srcset, '/mobile.webp');
phone.listeners.error();
assert.equal(phone.image.srcset, '/test.jpg 800w');
phone.slot.dispatchEvent(new Event('change'));
assert.equal(phone.image.srcset, '/test.jpg 800w');
console.log('PASS matching mobile hint, rotating the phone and fallback on image error.');

// Exercise the inline handoff with the real welcome handlers. As in browsers,
// closing a dialog queues its close event separately from the triggering click.
function journey({campaign = true, guide = true, visited = false, hash = '', now = start, phone = false, mobile = '/phone.jpg'} = {}) {
  const shared = {welcomeHtml: campaign ? 'fixture' : '', purchaseGuide: guide ? {photo:{src:'/full.jpg', mobile}} : null};
  const hints = [], classes = new Set();
  const location = {origin, hash};
  const window = Object.assign(new EventTarget(), {
    LUXUREAT_SHARED: shared, HTMLDialogElement: {prototype: {showModal() {}}}
  });
  const dismiss = Object.assign(new EventTarget(), {setAttribute() {}});
  const wechat = Object.assign(new EventTarget(), {
    textContent: 'Chat', dataset: {footerModal: 'wechat'}, cloneNode() { return this; },
    setAttribute() {}, replaceChildren() {}, querySelector() {}
  });
  const dialog = Object.assign(new EventTarget(), {
    dataset: {}, setAttribute() {}, append() {}, showModal() { this.open = true; },
    close() { this.open = false; }, remove() { this.removed = true; }
  });
  const card = {
    dataset: dates, querySelector: key => key === 'img[src]' ? null : {append() {}},
    querySelectorAll: key => key === 'a[href]' ? [{}, {}] : []
  };
  const document = Object.assign(new EventTarget(), {
    readyState: 'loading', head: {append: hint => hints.push(hint)},
    documentElement: {lang: 'en', classList: {add: name => classes.add(name), remove: name => classes.delete(name)}}, referrer: '', body: {append() {}},
    querySelector: key => key.includes('wechat.svg') ? {closest: () => wechat} : null,
    createElement: tag => ({
      template: {content: {querySelector: () => card}}, link: {}, button: dismiss, dialog, div: {append() {}}
    })[tag]
  });
  const offers = [];
  document.addEventListener('lux:purchase-ready', () => offers.push({
    flagged: shared.openPurchase, welcomeGone: !dialog.open && (!campaign || !!dialog.removed)
  }));
  let expire;
  vm.runInNewContext(source, {
    window, document, location, matchMedia: () => ({matches: phone}), CustomEvent: class extends Event {},
    performance: {getEntriesByType: () => [{type: 'navigate'}]},
    sessionStorage: {getItem: () => visited, setItem() {}},
    Date: {now: () => now, parse: Date.parse}, setTimeout(fn) { expire = fn; }, clearTimeout() {}
  });
  document.readyState = 'interactive';
  document.dispatchEvent(new Event('readystatechange'));
  return {dialog, dismiss, wechat, window, location, shared, offers, hints, classes, document, expire() { now = end; expire(); }};
}
for (const action of ['button', 'backdrop', 'escape', 'wechat', 'pagehide', 'expiry', 'hash', 'disabled']) {
  const flow = journey();
  assert.equal(flow.dialog.open, true);
  assert.equal(flow.offers.length, 0);
  if (action === 'hash') flow.location.hash = '#target';
  if (action === 'disabled') flow.shared.purchaseGuide = null;
  if (action === 'expiry') flow.expire();
  else if (action === 'pagehide') flow.window.dispatchEvent(new Event('pagehide'));
  else if (action === 'wechat') flow.wechat.dispatchEvent(new Event('click'));
  else if (action === 'backdrop') flow.dialog.dispatchEvent(new Event('click'));
  else if (action === 'escape') flow.dialog.close(); // native Escape default
  else flow.dismiss.dispatchEvent(new Event('click'));
  assert.equal(flow.dialog.open, false, action);
  assert.equal(flow.offers.length, 0, action);
  flow.dialog.dispatchEvent(new Event('close'));
  flow.dialog.dispatchEvent(new Event('close'));
  assert.equal(flow.hints.length, 0, 'No competing high-priority photo during the campaign');
  assert.equal(flow.classes.size, 0, 'Release the handoff guard');
  const requested = ['button', 'backdrop', 'escape'].includes(action);
  assert.deepEqual(flow.offers, requested ? [{flagged: true, welcomeGone: true}] : [], action);
}
for (const options of [{campaign: false}, {now: end}, {now: start - 1}]) {
  const flow = journey(options);
  assert(!flow.dialog.open);
  assert.equal(flow.offers.length, 1);
  assert.equal(flow.shared.openPurchase, true);
  assert.equal(flow.hints[0].href, '/full.jpg');
  flow.window.dispatchEvent(new Event('pagehide'));
  assert(!flow.shared.openPurchase);
}
for (const options of [{visited: true}, {campaign: false, visited: true}, {campaign: false, hash: '#target'},
  {guide: false}, {guide: false, campaign: false}, {hash: '#target'}]) {
  const flow = journey(options);
  assert.equal(flow.hints.length, 0);
  flow.location.hash = '';
  flow.dismiss.dispatchEvent(new Event('click'));
  flow.dialog.dispatchEvent(new Event('close'));
  assert.equal(flow.offers.length, 0);
  assert(!flow.shared.openPurchase);
}
console.log('PASS single first-visit guide handoff, deep links, WeChat, history and expiry.');

for (const mobile of ['/phone.jpg', '']) {
  const flow = journey({campaign: false, phone: true, mobile});
  assert.deepEqual(flow.hints, [{rel:'preload', as:'image', fetchPriority:'high', href:mobile || '/full.jpg'}]);
  assert(flow.classes.has('lux-welcome-pending'));
  if (mobile) flow.shared.releasePurchaseLayout();
  else flow.document.dispatchEvent(new Event('DOMContentLoaded'));
  assert.equal(flow.classes.size, 0, 'A failed or blocked script must not leave the page hidden');
  assert.equal(flow.shared.releasePurchaseLayout, undefined);
}
const stalled = journey({campaign:false, phone:true});
stalled.expire();
assert.equal(stalled.classes.size, 0, 'A stalled deferred script cannot lock the fold');
console.log('PASS direct guide phone hint, full fallback and parser guard cleanup.');

for (const lang of ['en', 'zh']) for (const route of ['index', 'product', 'blog']) {
  const page = fs.readFileSync(`theme/pages/${lang}/${route}.php`, 'utf8');
  const start = page.indexOf('luxureat_shared_head();');
  if (route !== 'index') {
    const hint = page.indexOf('luxureat_page_image_hint();');
    assert(hint > 0 && hint < start, 'List hero precedes shared assets');
    if (route === 'blog') {
      const prep = page.indexOf('luxureat_prepare_blog_styles();');
      assert(prep > 0 && prep < hint, 'Keep the blog hero at its existing priority');
    }
  }
  assert(start > 0 && start < page.indexOf('<!-- lux:fonts:start -->'), 'Discover eligible welcome media before stylesheets on ' + lang + '/' + route);
}
