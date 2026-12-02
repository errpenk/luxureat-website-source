const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
let frame;
const listeners = {};
const set = { cloneNode: () => set, setAttribute() {}, querySelectorAll: () => [], before() {}, after() {}, getBoundingClientRect: () => ({ width: 100 }) };
const section = { dataset: {}, matches: () => false, querySelector: () => set, addEventListener: (type, fn) => { listeners[type] = fn; }, setPointerCapture() {}, _x: 0, get scrollLeft() { return this._x; }, set scrollLeft(x) { this._x = Math.max(0, Math.min(280, Math.round(x))); } };
const source = fs.readFileSync('assets/js/home-interactions.js', 'utf8');
vm.runInNewContext(source.slice(0, source.indexOf('if (market)')), { document: { hidden: false, querySelector: () => null, querySelectorAll: () => [section], addEventListener() {} }, matchMedia: () => ({ matches: false }), requestAnimationFrame: (fn) => { frame = fn; } });
let now = 0;
let moved = 0;
for (let i = 0; i < 12000; i++) { const previous = section.scrollLeft; now += 1000 / 240; frame(now); const delta = section.scrollLeft - previous; moved += delta < -50 ? delta + 100 : delta; assert(section.scrollLeft >= 100 && section.scrollLeft < 200); }
assert(moved > 2200 && moved < 2300, '240 Hz animation must keep moving through repeated wraps');
listeners.pointerdown({ pointerType: 'touch', clientX: 20, pointerId: 1 });
listeners.pointermove({ clientX: -130 });
listeners.lostpointercapture();
const before = section.scrollLeft;
for (let i = 0; i < 120; i++) { now += 1000 / 240; frame(now); }
assert.notEqual(section.scrollLeft, before, 'animation must resume after an interrupted touch drag');
listeners.touchstart();
const held = section.scrollLeft;
for (let i = 0; i < 20; i++) { now += 16; frame(now); }
assert.equal(section.scrollLeft, held, 'automatic movement pauses only during an active finger gesture');
listeners.pointercancel();
section.scrollLeft += 20; // The browser performs native horizontal touch scrolling.
listeners.touchend();
const released = section.scrollLeft;
for (let i = 0; i < 20; i++) { now += 16; frame(now); }
assert.notEqual(section.scrollLeft, released, 'native touch scrolling must return to the loop after release');
const styles = fs.readFileSync('integration.css', 'utf8');
assert(styles.includes('touch-action: pan-x pan-y'), 'mobile cards must permit native horizontal swipes');
assert.match(styles, /\.lux-scroll-reveal\s*\{\s*opacity:\s*1;/, 'page content must stay visible before observer callbacks');
assert(styles.includes('@view-transition { navigation: auto; }'), 'supported browsers retain the old document during navigation');
console.log('Home marquees loop at 240 Hz and recover after interrupted touch dragging.');
