const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/core.js', 'utf8');
const block = source.slice(source.indexOf('const luxNativeLazyImages ='), source.indexOf('window.luxReaderLoadError ='));
let intersect, resize, mutate, options;
const image = (width, srcset='small.webp 300w, full.webp 1600w') => ({loading:'lazy', sizes:'auto, 100vw', srcset, getBoundingClientRect:()=>({width}), querySelectorAll:()=>[], matches:()=>true});
const images = [image(90), image(360), image(0), image(180, '')];
const observed=[], stopped=[], sizesObserved=[], sizesStopped=[];
class Element {}
vm.runInNewContext(block, {
  document:{querySelectorAll:selector=>{assert.equal(selector,'img[loading="lazy"]:not([data-lux-src])');return images;}, body:{}},
  luxIsMobile:true, Math, Element,
  window:{IntersectionObserver:true, ResizeObserver:true},
  IntersectionObserver:class {
    constructor(fn, config) {intersect=fn;options=config;}
    observe(image) {observed.push(image);}
    unobserve(image) {stopped.push(image);}
  },
  ResizeObserver:class {constructor(fn){resize=fn;} observe(image){sizesObserved.push(image);} unobserve(image){sizesStopped.push(image);}},
  MutationObserver:class {constructor(fn){mutate=fn;} observe(){}},
});
assert.deepEqual(observed, images);
assert.equal(options.rootMargin, '300px 0px');
assert.deepEqual(images.map(i=>i.sizes), ['auto, 90px','auto, 360px','auto, 100vw','auto, 100vw']);
intersect(images.map(target=>({target,isIntersecting:false})), {unobserve:image=>stopped.push(image)});
assert(images.every(image=>image.loading==='lazy'));
intersect(images.slice(0,2).map(target=>({target,isIntersecting:true})), {unobserve:image=>stopped.push(image)});
assert.equal(images[0].sizes,'90px');
assert.equal(images[1].loading,'eager');
images[0].getBoundingClientRect=()=>({width:120});
resize([{target:images[0]}]);
assert.equal(images[0].sizes,'120px');
const added=Object.assign(new Element(),image(175));
mutate([{addedNodes:[added],removedNodes:[]}]);
assert(observed.includes(added) && added.sizes==='auto, 175px');
mutate([{addedNodes:[],removedNodes:[added]}]);
assert(stopped.includes(added) && sizesStopped.includes(added));
console.log('PASS real card widths before prefetch, resize, hidden/art-directed fallback, dynamic dialog images and observer cleanup.');
