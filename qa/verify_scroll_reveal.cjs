const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/core.js', 'utf8');
const block = source.slice(source.indexOf('const initLuxScrollReveal ='), source.indexOf('document.querySelectorAll("[data-cert-quote-carousel]")'));
function node(group = null) {
  const classes = new Set();
  const result = {classes, matches: () => false, closest: selector => selector.startsWith('[hidden]') ? null : group,
    classList: {add: value => classes.add(value), toggle: (value, yes) => yes ? classes.add(value) : classes.delete(value)}};
  return result;
}
function run({vision = true, reduced = false, supported = true} = {}) {
  const text = node(), figure = node(), card = node(), step = node();
  card.closest = selector => selector.startsWith('[hidden]') ? null : card;
  step.closest = selector => selector.startsWith('[hidden]') ? null : step;
  const nested = node(card), stepText = node(step), observed = [];
  let callback, options;
  const page = {querySelectorAll: selector => {
    assert(!selector.includes('section,') && !selector.includes('video'), 'Do not transform background/parallax containers');
    return [text, figure, card, nested, step, stepText];
  }};
  const document = {body: {classList: {contains: () => false}},
    querySelector: selector => selector === '.lux-vision-page' && vision ? page : null,
    querySelectorAll: () => [text]};
  const context = {document, window: supported ? {IntersectionObserver: true} : {}, matchMedia: () => ({matches: reduced}),
    IntersectionObserver: class {constructor(fn, config) {callback = fn; options = config;} observe(element) {observed.push(element);}}};
  vm.runInNewContext(block + '\ninitLuxScrollReveal();', context);
  return {text, figure, card, step, nested, stepText, observed, callback, options};
}
const vision = run();
assert.deepEqual(vision.observed, [vision.text, vision.figure, vision.card, vision.step]);
assert.equal(vision.options.rootMargin, '0px');
assert(!vision.nested.classes.has('lux-scroll-reveal'), 'Grouped card content should not animate twice');
for (const visible of [true, false, true]) {
  vision.callback(vision.observed.map(target => ({target, isIntersecting: visible})));
  for (const element of vision.observed) assert.equal(element.classes.has('is-in-view'), visible, 'Reset on exit so entry can replay');
}
assert.equal(run({vision: false}).options.rootMargin, '0px 0px -8%', 'Keep the house behavior elsewhere');
assert.equal(run({reduced: true}).observed.length, 0, 'Reduced motion stays readable without animation');
assert.equal(run({supported: false}).observed.length, 0, 'Unsupported observers leave content visible');
console.log('PASS repeatable vision entry, grouped content, unchanged other pages and reduced-motion fallbacks.');
