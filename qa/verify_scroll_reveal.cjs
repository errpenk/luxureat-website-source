const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/core.js', 'utf8');
const block = source.slice(source.indexOf('const initLuxScrollReveal ='), source.indexOf('document.querySelectorAll("[data-cert-quote-carousel]")'));
function node({parent = null, protectedUI = false, protectedChild = false, height = 100, top = 100, width = 300} = {}) {
  const classes = new Set();
  const element = {classes, parent, protectedUI, protectedChild,
    getBoundingClientRect: () => ({width, height, top, bottom: top + height}),
    matches: () => false,
    querySelector: () => protectedChild ? {} : null,
    closest(selector) {
      for (let p = this; p; p = p.parent) {
        if (selector === '.lux-section-motion' ? p.classes.has('lux-section-motion') : p.protectedUI) return p;
      }
      return null;
    },
    classList: {
      contains: value => classes.has(value), add: (...values) => values.forEach(value => classes.add(value)),
      remove: (...values) => values.forEach(value => classes.delete(value)),
      toggle: (value, yes) => yes ? classes.add(value) : classes.delete(value),
    },
  };
  return element;
}
function run({product = false, reduced = false, supported = true, height = 800} = {}) {
  const card = node(), text = node(), nested = node({parent: card}), offscreen = node({top: height + 100});
  const ui = node({protectedUI: true}), timeline = node({protectedUI: true}), portrait = node({protectedUI: true});
  const large = node({height: height * 2}), largeText = node({parent: large}), hidden = node({width: 0});
  const uiContainer = node({protectedChild: true});
  const items = [card, nested, text, offscreen, ui, timeline, portrait, large, largeText, hidden, uiContainer];
  const area = {querySelectorAll: () => items};
  const observers = [];
  const document = {documentElement: {clientHeight: height},
    querySelector: () => product ? {} : null,
    querySelectorAll: selector => {
      if (selector.includes('.timeline')) return [timeline, portrait];
      assert(selector.includes('body > header:not(.lux-header)'), 'Standalone hero content is included without animating navigation');
      return [area];
    },
  };
  const context = {document, window: supported ? {IntersectionObserver: true} : {}, matchMedia: () => ({matches: reduced}),
    IntersectionObserver: class {constructor(callback, options) {this.callback = callback; this.options = options; this.targets = []; observers.push(this);} observe(element) {this.targets.push(element);}}};
  vm.runInNewContext(block + '\ninitLuxScrollReveal();', context);
  return {context, card, text, nested, offscreen, ui, timeline, portrait, large, largeText, hidden, uiContainer, observers};
}
for (const height of [800, 900]) {
  const r = run({height}), motion = r.observers.find(o => o.options.rootMargin === `${-Math.round(height * .06)}px 0px ${-Math.round(height * .08)}px`);
  assert.deepEqual(motion.targets, [r.card, r.text, r.offscreen, r.largeText]);
  assert(r.card.classes.has('is-section-visible'), 'Initial viewport content stays readable');
  assert(!r.offscreen.classes.has('is-section-visible'), 'Below-fold content prepares for entry');
  assert(!r.nested.classes.has('lux-section-motion'), 'No nested/doubled fades');
  assert(!r.large.classes.has('lux-section-motion'), 'Large containers stay still while their children animate');
  assert(!r.ui.classes.has('lux-section-motion') && !r.uiContainer.classes.has('lux-section-motion'), 'Component choreography is untouched');
  assert(r.timeline.classes.has('lux-scroll-reveal') && r.portrait.classes.has('lux-scroll-reveal'), 'Existing timeline and portrait observers remain');
  for (const visible of [true, false, true]) {
    motion.callback(motion.targets.map(target => ({target, isIntersecting: visible, boundingClientRect: {bottom: -10}, rootBounds: {top: 40}})));
    for (const target of motion.targets) assert.equal(target.classes.has('is-section-visible'), visible);
  }
  vm.runInNewContext('initLuxScrollReveal();', r.context);
  assert.equal(r.observers.at(-1).targets.length, 0, 'Repeated initialization never stacks observers on existing targets');
}
for (const options of [{product:true}, {reduced:true}, {supported:false}]) assert.equal(run(options).observers.length, 0, 'Products, reduced-motion and unsupported browsers remain readable without added motion');
assert(!fs.readFileSync('theme/assets/js/new-arrivals.js','utf8').includes('item.classList.add("lux-new-reveal")'), 'New arrivals uses the same content entrance system');
console.log('PASS unified repeatable content motion, UI/timeline isolation, nested/large containers, mobile/desktop and product/reduced-motion exclusions.');
