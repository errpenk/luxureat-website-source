const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('theme/assets/js/home-interactions.js', 'utf8');
const marquee = source.slice(source.indexOf('const initHomeMarquee'), source.indexOf("const initHomeMarquees ="));

for (const lang of ['zh-Hans', 'en']) {
  const frames = new Set();
  let resize, toggle, width = 900;
  const set = {
    cloneNode: () => ({ setAttribute() {}, querySelectorAll: () => [] }),
    before() {}, after() {}, getBoundingClientRect: () => ({ width }),
    querySelector: () => null, querySelectorAll: () => [{}, {}, {}],
  };
  const element = () => ({
    setAttribute(name, value) { this[name] = value; },
    addEventListener(type, handler) { this[type] = handler; },
    append(button) { toggle = button; },
  });
  const section = {
    ...element(), dataset: {}, id: 'verified-reviews', scrollLeft: 0,
    matches: selector => selector === '.lux-home-testimonials',
    querySelector: () => set, classList: { add() {}, toggle() {} },
    after() {}, focus() {}, removeAttribute() {}, scrollIntoView() {},
  };
  vm.runInNewContext(marquee + '\ninitHomeMarquee(section); initHomeMarquee(section);', {
    section, document: { documentElement: { lang }, createElement: element, addEventListener() {} },
    requestAnimationFrame(fn) { frames.add(fn); return fn; },
    cancelAnimationFrame(fn) { frames.delete(fn); },
    matchMedia: () => ({ matches: false }),
    ResizeObserver: class { constructor(fn) { resize = fn; } observe() {} },
    IntersectionObserver: class { observe() {} },
  });
  resize(); // Initial ResizeObserver delivery before first paint.
  assert.equal(section.scrollLeft, width);
  assert.equal(toggle['aria-controls'], section.id);
  assert.equal(toggle.textContent, lang === 'en' ? 'View all 3 reviews' : '查看全部 3 条评价');
  section.scrollLeft = 1200;
  toggle.click();
  assert.equal(toggle['aria-expanded'], 'true');
  assert.equal(frames.size, 0);
  assert.equal(toggle.textContent, lang === 'en' ? 'Collapse reviews' : '收起评价');
  width = 600;
  resize();
  section.touchstart({ touches: [{ clientX: 120, clientY: 0 }] });
  section.touchmove({ touches: [{ clientX: 80, clientY: 0 }] });
  assert.equal(section.scrollLeft, 0, 'No scrolling or intercepted gestures in grid mode');
  toggle.click();
  assert.equal(section.scrollLeft, 800, 'Restore the same review after resizing');
  assert.equal(toggle['aria-expanded'], 'false');
  toggle.click();
  toggle.click();
  assert.equal(frames.size, 1);
}

const schedule = source.slice(source.indexOf('const initHomeMarquees ='), source.indexOf("document.addEventListener('lux:exhibitions-ready'"));
const initialized = [];
const watched = new Set();
let deliver;
vm.runInNewContext(schedule, {
  location: {hash: ""},
  document: {querySelectorAll: selector => selector === '.lux-home-exhibitions' ? ['exhibition'] : ['reviews']},
  initHomeMarquee: section => initialized.push(section),
  IntersectionObserver: class {
    constructor(callback, options) {
      assert.equal(options.rootMargin, '1200px 0px');
      deliver = isIntersecting => callback([{target: 'reviews', isIntersecting}], this);
    }
    observe(section) { watched.add(section); }
    unobserve(section) { watched.delete(section); }
  },
});
assert.deepEqual(initialized, ['exhibition']);
deliver(false);
assert.deepEqual(initialized, ['exhibition']);
assert(watched.has('reviews'));
deliver(true);
assert.deepEqual(initialized, ['exhibition', 'reviews']);
assert.equal(watched.size, 0);
