const fs = require('node:fs'), assert = require('node:assert/strict');
const vm = require('node:vm');

// A slow or failed font must never hide an already rendered title.
const head = fs.readFileSync('theme/chinese-fonts.php', 'utf8');
assert.doesNotMatch(head, /<script|document\.fonts|lux-font-pending|visibility\s*:\s*hidden/);
assert.match(head, /data-lux-heading-glyphs/, 'Keep offline subset generation independent of JS');
for (const file of ['theme/assets/fonts/chinese/fonts.css', 'theme/chinese-fonts.php']) {
  const faces = fs.readFileSync(file, 'utf8').match(/@font-face\{[^}]+\}/g);
  assert(faces?.length, file);
  for (const face of faces) assert.match(face, /font-display:swap/, file);
}
for (const file of ['theme/integration.css', 'theme/assets/js/core.js']) {
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /lux-font-pending/, file);
}
console.log('PASS Chinese headings are visible independently of font readiness and script execution.');

const listFonts = fs.readFileSync('theme/assets/js/product-fonts.js', 'utf8');
for (const mode of ['phone', 'no phone hero']) {
  const changes = [], sheet = {media:'print', removeAttribute(name) {assert.equal(name, 'onload');}};
  const content = {querySelector(selector) {assert.equal(selector, 'link[rel="stylesheet"]'); return sheet;}};
  const elements = {
    'template[data-lux-product-font-links]': {content, replaceWith(fragment) {assert.equal(fragment, mode === 'phone' ? sheet : content); changes.push('links');}},
    'style[data-lux-product-font-faces]': {removeAttribute(name) {assert.equal(name, 'media'); changes.push('faces');}}
  };
  let release;
  const window = {};
  if (mode === 'phone') window.luxAfterProductHero = callback => { release = callback; };
  vm.runInNewContext(listFonts, {window, document: {querySelector: selector => elements[selector]}});
  if (mode === 'phone') {
    assert.deepEqual(changes, []);
    release();
    assert.equal(sheet.media, 'all');
  }
  assert.deepEqual(changes, ['faces', 'links']);
}
console.log('PASS phone product fonts follow hero release, desktop and missing hero stay immediate.');

const css = fs.readFileSync('theme/integration.css', 'utf8');
assert.match(css, /\.lux-nav-item:not\(:hover\):not\(:focus-within\) \.lux-nav-flyout\s*\{\s*--lux-page-heading:\s*serif;\s*\}/);
const core = fs.readFileSync('theme/assets/js/core.js', 'utf8');
const productFonts = core.slice(core.indexOf('const initLuxProductFonts ='), core.indexOf('window.luxPrioritizeReaderImages ='));
for (const mode of ['zh', 'en', 'unsupported']) {
  const observers = [], timers = [], events = new EventTarget();
  const block = () => {
    const classes = new Set();
    return {classes, classList: {add: name => classes.add(name), remove: name => classes.delete(name)}};
  };
  const card = block(), panels = [];
  const context = {
    window: events,
    document: {
      documentElement: {lang: mode === 'en' ? 'en' : 'zh-CN'},
      querySelectorAll: selector => selector === '.lux-product-card-description' ? [card] : panels
    },
    setTimeout: (callback, delay) => {assert(delay > 0 && delay <= 10000); timers.push(callback);}
  };
  if (mode !== 'unsupported') context.IntersectionObserver = class {
    constructor(callback, config) { this.callback = callback; this.root = config.root; this.targets = new Set(); observers.push(this); }
    observe(target) { this.targets.add(target); }
    unobserve(target) { this.targets.delete(target); }
    disconnect() { this.targets.clear(); }
  };
  vm.runInNewContext(productFonts, context);
  if (mode !== 'zh') {assert.equal(card.classes.size, 0); assert.equal(observers.length, 0); continue;}
  assert(card.classes.has('lux-defer-product-fonts'));
  const page = observers[0];
  assert.equal(page.root, null);
  page.callback([{target: card, isIntersecting: false}]);
  assert(card.classes.has('lux-defer-product-fonts'));
  page.callback([{target: card, isIntersecting: true}]);
  assert.equal(card.classes.size, 0);
  assert.equal(page.targets.size, 0);
  const story = block();
  panels.push({querySelectorAll: selector => selector.includes('.lux-product-story') ? [story] : []});
  events.dispatchEvent(new Event('lux:product-rendered'));
  events.dispatchEvent(new Event('lux:product-rendered'));
  assert.equal(observers.length, 2, 'Never re-defer a visible card or a registered panel');
  assert.equal(observers[1].root, panels[0]);
  assert(observers[1].targets.has(story));
  assert(story.classes.has('lux-defer-product-fonts'));
  timers.forEach(expire => expire());
  assert.equal(story.classes.size, 0);
  assert.equal(observers[1].targets.size, 0);
}
console.log('PASS closed flyouts, product font lookahead, dynamic panels, timeout and unsupported browsers.');
