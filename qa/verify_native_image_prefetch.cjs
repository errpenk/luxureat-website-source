const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/core.js', 'utf8');
const block = source.slice(source.indexOf('const luxNativeLazyImages ='), source.indexOf('window.luxReaderLoadError ='));
let callback, options;
const images = [{loading:'lazy', sizes:'auto, (max-width: 600px) 30vw, 408px'}, {loading:'lazy', sizes:'100vw'}, {loading:'lazy'}];
const observed = [], stopped = [];
vm.runInNewContext(block, {
  document:{querySelectorAll(selector) {
    assert(selector.includes('.lux-vision-page img[loading="lazy"][sizes^="auto"]'));
    return images;
  }},
  luxIsMobile:true,
  window:{IntersectionObserver:true},
  IntersectionObserver:class {
    constructor(fn, config) {callback=fn;options=config;}
    observe(image) {observed.push(image);}
  }
});
assert.deepEqual(observed, images);
assert.equal(options.rootMargin, '600px 0px');
callback(images.map(target=>({target,isIntersecting:false})), {unobserve:image=>stopped.push(image)});
assert(images.every(image=>image.loading==='lazy'));
callback(images.map(target=>({target,isIntersecting:true})), {unobserve:image=>stopped.push(image)});
assert(images.every(image=>image.loading==='eager'));
assert.equal(images[0].sizes,'(max-width: 600px) 30vw, 408px');
assert.equal(images[1].sizes,'100vw');
assert.equal(images[2].sizes,undefined);
assert.deepEqual(stopped,images);
console.log('PASS near-viewport image prefetch preserves authored responsive widths and leaves offscreen images lazy.');
