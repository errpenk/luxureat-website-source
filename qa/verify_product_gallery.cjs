const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/products.js', 'utf8');
const code = source.slice(source.indexOf('function luxCenterProductGallery'), source.indexOf('function initLuxProductDetails'));
function layout({galleryHeight = 324, imageHeight = 116.2734375, viewport = 682, offset = 0, desktop = true, missing = false} = {}) {
  const values = {};
  const image = {getBoundingClientRect: () => ({height: imageHeight})};
  const hero = {};
  const gallery = {parentElement: hero, querySelector: () => missing ? null : image, getBoundingClientRect: () => ({height: galleryHeight}), style: {setProperty: (name, value) => {values[name] = parseFloat(value);}}};
  const body = {clientHeight: viewport, offsetTop: offset, closest: () => ({}), querySelector: () => gallery};
  vm.runInNewContext(code + '\nluxCenterProductGallery(body);', {body, matchMedia: () => ({matches: desktop}), getComputedStyle: (element, pseudo) => pseudo ? {height: '66px'} : {paddingTop: '76.8px'}});
  return values;
}
for (const [galleryHeight, imageHeight] of [[324, 116.2734375], [434.9375, 434.9375], [520, 520]]) {
  for (const viewport of [682, 900]) {
    const values = layout({galleryHeight, imageHeight, viewport});
    assert.equal(values['--lux-gallery-top'] + galleryHeight / 2, (viewport + 66) / 2, 'The image/thumbnail group centers in the visible reader below its fixed header');
    assert.equal(values['--lux-gallery-start'] + 76.8, values['--lux-gallery-top'], 'Opening the reader starts at the same centered position as sticky scrolling');
  }
}
assert.equal(layout({viewport: 734, offset: 66})['--lux-gallery-top'], (734 - 324) / 2, 'A header outside the scroll viewport is not subtracted twice');
assert.equal(layout({viewport: 400, galleryHeight: 450, imageHeight: 450})['--lux-gallery-top'], 78, 'An oversized group remains reachable below the fixed controls');
for (const options of [{desktop: false}, {viewport: 0}, {missing: true}]) assert.deepEqual(layout(options), {}, 'Mobile, hidden and empty readers do not receive desktop positioning');
console.log('PASS product gallery viewport centering, initial position, portrait/landscape sizes, resizing and mobile/hidden states.');

// Permalinks must bind to the rendered page with no catalogue data or extra API read.
for (const lang of ['en', 'zh']) {
  let click, initialized, zoomed;
  const observed = [];
  const main = {removeAttribute() {}, closest: () => null};
  const enlarged = {removeAttribute() {}};
  let onClose, playing = false, observeStorage;
  const player = {
    setAttribute() {}, hasAttribute: () => true, removeAttribute(key) { delete this[key]; },
    play() { playing = true; return Promise.resolve(); }, pause() { playing = false; }, load() {}
  };
  const secondary = {src: '/second.webp', srcset: '/second.webp 640w', alt: 'Second', hasAttribute: () => false};
  const button = () => ({
    classList: {toggle() {}}, setAttribute() {},
    addEventListener(name, fn) { this[name] = fn; },
    getBoundingClientRect: () => ({top: 0, bottom: 60})
  });
  const primary = {...secondary, src: '/first.webp', alt: 'First'};
  const thumbs = [primary, secondary].map(photo => ({...button(), querySelector: () => photo}));
  const imageButton = {...button(), before() {}, querySelector: () => main};
  const rail = {...button(), scrollTop: 0};
  const gallery = {
    ...button(), querySelectorAll: () => thumbs,
    querySelector: key => ({'.lux-product-image': imageButton, '.lux-product-thumbs': rail})[key]
  };
  const controls = {span: {}, '.lux-product-expand': button(), '.lux-product-next': button(), '.lux-product-prev': button()};
  const container = () => ({...button(), append() {}, insertAdjacentHTML() {}, querySelector: key => controls[key]});
  const body = {clientHeight: 0, querySelector: () => gallery};
  const page = {
    dataset: {},
    querySelector: key => key === '.lux-product-body' ? body : main,
    querySelectorAll: () => thumbs,
    addEventListener(name, callback) { if (name === 'click') click = callback; }
  };
  const dialog = {
    setAttribute() {}, addEventListener(name, fn) { if (name === 'close') onClose = fn; }, showModal() { zoomed = true; },
    querySelector: key => key === 'img' ? enlarged : key === 'video' ? player : {addEventListener() {}}
  };
  const document = {
    documentElement: {lang}, body: {appendChild() {}}, createElement: tag => tag === "dialog" ? dialog : container(),
    querySelector: key => key === '[data-product-page-reader]' ? page : null,
    addEventListener(name, callback) { if (name === 'DOMContentLoaded') initialized = callback; }
  };
  vm.runInNewContext(source.slice(source.indexOf('function luxBindProductGallery')), {
    document, navigator: {}, matchMedia: () => ({matches: true}),
    IntersectionObserver: class { constructor(cb) { observeStorage = cb; } disconnect() {} observe() {} },
    ResizeObserver: class { disconnect() {} observe(node) { observed.push(node); } }
  });
  initialized();
  assert.equal(observed[0], body);
  assert.equal(controls.span.textContent, '1/2');
  controls['.lux-product-prev'].click();
  assert.equal(controls.span.textContent, '2/2');
  assert.equal(main.src, secondary.src);
  controls['.lux-product-next'].click();
  assert.equal(main.src, primary.src);
  thumbs[1].click();
  assert.equal(main.src, secondary.src);
  assert.equal(main.srcset, secondary.srcset);
  click({target: {closest: key => key === '[data-product-image-zoom]' ? {querySelector: () => main} : null}});
  assert(zoomed && enlarged.src === secondary.src && enlarged.alt === secondary.alt);
  const clip = {dataset: {luxPoster: '/poster.webp'}, querySelector: () => ({dataset: {src: '/clip.mp4'}}), getAttribute: () => 'Clip'};
  click({target: {closest: key => key === '[data-product-image-zoom]' ? {querySelector: el => el === 'video' ? clip : null} : null}});
  assert(enlarged.hidden && !player.hidden && playing && player.src === '/clip.mp4' && player.poster === '/poster.webp');
  onClose();
  assert(!playing && !player.src);
  const hidden = {closest: () => ({classList: {contains: () => false}}), loading: 'lazy'};
  const storage = {isConnected: true, querySelector: () => main, querySelectorAll: () => [hidden]};
  observeStorage([{target: storage, isIntersecting: true}], {unobserve() {}});
  assert.equal(hidden.loading, 'eager');
  assert.equal(hidden.fetchPriority, 'low');
}
const single = {querySelectorAll: () => [{}], querySelector: () => ({})};
vm.runInNewContext(source.slice(source.indexOf('function luxProductGalleryControls'), source.indexOf('function luxCenterProductGallery')) +
  '\nluxProductGalleryControls(single, {}, "en");', {single}); // Single images require no DOM creation.
console.log('PASS permalink gallery binds without catalogue data, switches images and opens the selected image.');
