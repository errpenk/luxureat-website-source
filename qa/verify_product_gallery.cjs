const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/products.js', 'utf8');
const code = source.slice(source.indexOf('function luxCenterProductGallery'), source.indexOf('function initLuxProductDetails'));
function layout({galleryHeight = 324, imageHeight = 116.2734375, viewport = 682, offset = 0, desktop = true, missing = false} = {}) {
  const values = {};
  const stage = {classList: {toggle(name, active) {
    assert.equal(name, 'has-short-cover');
    values.compact = active;
  }}};
  const image = {closest: selector => selector === '.lux-product-stage' ? stage : null, getBoundingClientRect: () => ({height: imageHeight})};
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
for (const [imageHeight, compact] of [[120, true], [179.5, true], [180, false], [320, false]]) {
  assert.deepEqual(layout({desktop: false, imageHeight}), {compact}, 'Mobile uses the same height threshold without desktop positioning');
  assert.equal(layout({imageHeight}).compact, compact);
}
for (const options of [{viewport: 0}, {missing: true}]) assert.deepEqual(layout(options), {}, 'Hidden and empty readers do not receive positioning');
console.log('PASS product gallery viewport centering, initial position, portrait/landscape sizes, resizing and mobile/hidden states.');

// Permalinks must bind to the rendered page with no catalogue data or extra API read.
for (const lang of ['en', 'zh']) {
  let click, initialized, zoomed;
  const observed = [];
  const dimensions = lang === 'zh' ? {width: '400', height: '600'} : {};
  const main = {
    getAttribute: name => dimensions[name], removeAttribute(name) { delete dimensions[name]; },
    closest: () => null
  };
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
  let stage;
  const imageButton = {...button(), before(node) { stage = node; }, querySelector: () => main};
  const rail = {...button(), scrollTop: 0};
  const gallery = {
    ...button(), querySelectorAll: () => thumbs,
    querySelector: key => ({'.lux-product-image': imageButton, '.lux-product-thumbs': rail})[key]
  };
  const controls = {span: {}, '.lux-product-expand': button(), '.lux-product-next': button(), '.lux-product-prev': button()};
  const container = () => ({...button(), style: {}, append() {}, insertAdjacentHTML() {}, querySelector: key => controls[key]});
  const body = {clientHeight: 0, querySelector: key => key === ".lux-product-storage-gallery" ? null : gallery};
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
  const coverRatio = lang === 'zh' ? '400 / 600' : undefined;
  assert.equal(stage.style.aspectRatio, coverRatio);
  controls['.lux-product-prev'].click();
  assert.equal(controls.span.textContent, '2/2');
  assert.equal(main.src, secondary.src);
  controls['.lux-product-next'].click();
  assert.equal(main.src, primary.src);
  thumbs[1].click();
  assert.equal(main.src, secondary.src);
  assert.equal(main.srcset, secondary.srcset);
  assert.equal(stage.style.aspectRatio, coverRatio, 'Changing photos must preserve the initial frame ratio');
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

// Detail galleries share arrow, swipe and keyboard state with their thumbnail rail.
(async () => {
  const element = () => ({
    classList: {add() {}, contains() { return this.active; }, toggle(name, active) { this.active = active; }},
    addEventListener(name, fn) { this[name] = fn; },
    setAttribute(name, value) { this[name] = value; }, focus() { this.focused = true; }
  });
  const thumbs = Array.from({length: 4}, element);
  let resolve;
  const slow = {complete: false, decode: () => new Promise(done => { resolve = done; })};
  const slides = thumbs.map((_, i) => ({...element(), querySelector: () => i === 1 ? slow : {complete: true}}));
  slides[0].classList.active = true;
  const next = element(), prev = element(), count = {};
  const nav = {querySelector: key => ({span: count, '.lux-product-prev': prev, '.lux-product-next': next})[key]};
  const gallery = {
    ...element(), isConnected: true,
    querySelectorAll: key => key === '[data-storage-index]' ? thumbs : slides,
    querySelector: key => key === '.lux-product-storage-thumbs' ? {before(node) { assert.equal(node, nav); }} : null
  };
  vm.runInNewContext(source.slice(source.indexOf('function luxImageButton'), source.indexOf('function luxProductGalleryControls')) +
    '\nluxProductStorageControls(gallery, "zh");', {gallery, document: {createElement: () => nav}});
  assert.equal(count.textContent, '1/4');
  assert.match(nav.innerHTML, /上一张/);
  prev.click();
  assert.equal(count.textContent, '4/4');
  next.click();
  const pending = next.click();
  assert.equal(count.textContent, '1/4');
  next.click();
  resolve();
  await pending;
  assert.equal(count.textContent, '3/4', 'A delayed image must not supersede a later click');
  assert.equal(thumbs[2]['aria-pressed'], 'true');
  gallery.keydown({key: 'ArrowRight', preventDefault() {}, target: thumbs[2]});
  assert(thumbs[3].focused && slides[3].classList.active);
  gallery.touchstart({touches: [{clientX: 120, clientY: 0}]});
  gallery.touchend({touches: [], changedTouches: [{clientX: 24, clientY: 5}]});
  assert.equal(count.textContent, '1/4');
  thumbs[3].click();
  assert.equal(count.textContent, '4/4');
  assert.equal(slides.filter(s => s.classList.active).length, 1);
})().catch(error => { console.error(error); process.exitCode = 1; });

// Selecting the cover must not request the video. The second slide is an
// interactive video and never replaces an existing product image.
{
  const element = () => ({
    dataset: {}, style: {}, classList: {toggle() {}}, setAttribute(k,v) {this[k]=v;}, getAttribute(k) {return this[k];},
    addEventListener(k,f) {this[k]=f;}, getBoundingClientRect: () => ({top:0,bottom:40}),
    insertAdjacentHTML() {}, after(node) {this.afterNode=node;}, append(node) {this.child=node;},
    querySelector(key) {return key==='img' ? this.child : key==='video' ? null : buttons[key];}
  });
  const image = {src:'cover.jpg', getAttribute() {return '400';}};
  const main = {...element(),before() {}, querySelector:()=>image};
  const cover = {...element(),child:image};
  const buttons = {span:{},'.lux-product-next':element(),'.lux-product-prev':element(),'.lux-product-expand':element()};
  const nodes = {'.lux-product-image':main,'.lux-product-thumbs':element(),'[data-collection-clip]':{dataset:{collectionClip:'film.mp4',cover:'poster.jpg'}}};
  const gallery = {...element(),querySelectorAll:()=>[cover],querySelector:key=>nodes[key]};
  let player;
  const document = {createElement: tag => tag==='video' ? (player={...element(),play(){this.playing=true;return Promise.resolve();},pause(){this.playing=false;}}) : element()};
  vm.runInNewContext(source.slice(source.indexOf('function luxImageButton'), source.indexOf('function luxCenterProductGallery')) +
    '\nluxProductGalleryControls(gallery, lightbox, "zh");', {gallery,lightbox:element(),document,Image:class {}});
  assert.equal(player,undefined);
  assert.equal(buttons.span.textContent,'1/2');
  cover.afterNode.click();
  assert.equal(buttons.span.textContent,'2/2');
  assert(player.playing && player.controls && player.playsInline && player.muted);
  assert.equal(player.src,'film.mp4');
  buttons['.lux-product-next'].click();
  assert(player.hidden && !player.playing);
  assert.equal(image.src,'cover.jpg');
}
