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
function prepare({visited = false, now = start, valid = true, mobile = false} = {}) {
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
    matchMedia:()=>slot, window:{addEventListener:(type, cb)=>{ listeners[type] = cb; }, LUXUREAT_SHARED:{welcomeHtml:'fixture'}, HTMLDialogElement:{prototype:{showModal(){}}}},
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

for (const lang of ['en', 'zh']) for (const route of ['index', 'product', 'blog']) {
  const page = fs.readFileSync(`theme/pages/${lang}/${route}.php`, 'utf8');
  const start = page.indexOf('luxureat_shared_head();');
  assert(start > 0 && start < page.indexOf('<!-- lux:fonts:start -->'), 'Discover eligible welcome media before stylesheets on ' + lang + '/' + route);
}
