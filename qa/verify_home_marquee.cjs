const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
let frame;
const listeners = {};
const set = { cloneNode: () => set, setAttribute() {}, querySelectorAll: () => [], before() {}, after() {}, getBoundingClientRect: () => ({ width: 100 }) };
const section = { dataset: {}, matches: () => false, querySelector: () => set, addEventListener: (type, fn) => { listeners[type] = fn; }, setPointerCapture() {}, hasPointerCapture:()=>false, _x: 0, get scrollLeft() { return this._x; }, set scrollLeft(x) { this._x = Math.max(0, Math.min(280, Math.round(x))); } };
const source = fs.readFileSync('assets/js/home-interactions.js', 'utf8');
vm.runInNewContext(source.slice(0, source.indexOf('if (market)')), { document: { hidden: false, querySelector: () => null, querySelectorAll: () => [section], addEventListener:(type,fn)=>{listeners[type]=fn;} }, ResizeObserver:class {observe(){}}, IntersectionObserver:class {observe(){}}, matchMedia: () => ({ matches: false }), requestAnimationFrame: (fn) => { frame = fn; } });
let now = 0;
let moved = 0;
for (let i = 0; i < 12000; i++) { const previous = section.scrollLeft; now += 1000 / 240; frame(now); const delta = section.scrollLeft - previous; moved += delta < -50 ? delta + 100 : delta; assert(section.scrollLeft >= 100 && section.scrollLeft < 200); }
assert(moved > 2200 && moved < 2300, '240 Hz animation must keep moving through repeated wraps');
for (let i=0;i<1000;i++) {
  const id=i+1;
  listeners.pointerdown({isPrimary:true,pointerType:'touch',pointerId:id,clientX:250,clientY:100});
  for(let j=1;j<=6;j++) listeners.pointermove({pointerId:id,clientX:250-j*95,clientY:102});
  listeners[i%2?'pointerup':'pointercancel']({pointerId:id});
  for(let j=0;j<4;j++) {now+=16;frame(now);}
  assert(section.scrollLeft>=100&&section.scrollLeft<200,'repeated long swipes must remain within the populated middle set');
}
const before=section.scrollLeft;
for(let i=0;i<20;i++){now+=16;frame(now);}
assert.notEqual(section.scrollLeft,before,'animation resumes after repeated cancellations');
const verticalStart=section.scrollLeft;
listeners.pointerdown({isPrimary:true,pointerType:'touch',pointerId:9999,clientX:100,clientY:100});
listeners.pointermove({pointerId:9999,clientX:102,clientY:180});
assert.equal(section.scrollLeft,verticalStart,'vertical swipes remain browser gestures');
listeners.pointercancel({pointerId:9999});
let prevented=0,stopped=0;
listeners.pointerdown({isPrimary:true,pointerType:'touch',pointerId:10000,clientX:200,clientY:100});
listeners.pointermove({pointerId:10000,clientX:100,clientY:100});
listeners.pointerup({pointerId:10000});
listeners.click({preventDefault:()=>prevented++,stopPropagation:()=>stopped++});
assert.equal(prevented,1);assert.equal(stopped,1,'drag release must not activate a card link');
assert(!source.includes("item.loading = 'eager'"),'clones must not force all exhibition images to decode at once');
const styles = fs.readFileSync('integration.css', 'utf8');
assert(fs.readFileSync('assets/css/home-editorial.css','utf8').includes('touch-action: pan-y pinch-zoom'), 'horizontal drags must not race with native inertia');
assert.match(styles, /\.lux-scroll-reveal\s*\{\s*opacity:\s*1;/, 'page content must stay visible before observer callbacks');
assert(!styles.includes('@view-transition'), 'document changes must not wait on a cross-page snapshot animation');
console.log('Home marquees loop at 240 Hz, survive 1000 long swipes and cancellations, and suppress drag clicks.');
