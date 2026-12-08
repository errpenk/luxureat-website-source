const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('theme/assets/js/core.js', 'utf8');
const code = source.slice(source.indexOf('function initLuxVisionCards()'), source.indexOf('function initLuxHomeServiceCards()'));
let mobile = true;
let intersect;
const cards = Array.from({length: 3}, () => {
  const state = new Set(), listeners = {};
  return {state, listeners, addEventListener(type, fn) {listeners[type] = fn;}, classList: {
    contains: key => state.has(key), remove: key => state.delete(key), toggle: (key, on) => on ? state.add(key) : state.delete(key),
  }};
});
const context = {document: {querySelectorAll(selector) {assert.equal(selector, '.lux-vision-page .direction-card-media'); return cards;}},
  window:{IntersectionObserver:true}, IntersectionObserver:class {
    constructor(callback,options){intersect=callback;assert.equal(options.rootMargin,'-80px 0px 0px');}
    observe(){}
  },
  matchMedia(query) {assert.equal(query, '(max-width: 600px), (hover: none)'); return {matches: mobile};}};
vm.runInNewContext(code + '\ninitLuxVisionCards();', context);
function click(card, action = false, extra = {}) {
  let prevented = false;
  card.listeners.click({detail: 1, target: {closest: () => action}, preventDefault() {prevented = true;}, ...extra});
  return prevented;
}
assert.equal(click(cards[0], true), true, 'An unrevealed card cannot navigate on the first tap');
assert(cards[0].state.has('is-active'));
assert.equal(click(cards[0], true), false, 'The revealed action follows its native WordPress link');
assert.equal(click(cards[0]), true, 'The image outside the action stays in preview');
assert.equal(click(cards[1]), true);
assert(cards[0].state.has('is-active') && cards[1].state.has('is-active'), 'A tap cannot hide another visible card');
intersect([{target:cards[0],isIntersecting:false,intersectionRatio:0}]);
cards[1].listeners.focusout(); assert(cards[1].state.has('is-active'), 'Moving focus does not hide a visible touch action');
intersect([{target:cards[1],isIntersecting:false,intersectionRatio:0}]);assert(!cards[1].state.has('is-active'));
intersect([{target:cards[2],isIntersecting:true,intersectionRatio:.1}]);assert(!cards[2].state.has('is-active'));
intersect([{target:cards[2],isIntersecting:true,intersectionRatio:.3}]);assert(cards[2].state.has('is-active'));
assert.equal(click(cards[2],true),false,'A scrolled-in action navigates on one tap');
intersect([{target:cards[2],isIntersecting:false,intersectionRatio:0}]);assert(!cards[2].state.has('is-active'));
intersect([{target:cards[2],isIntersecting:true,intersectionRatio:.5}]);assert(cards[2].state.has('is-active'),'Returning to a card reveals its action again');
intersect([{target:cards[2],isIntersecting:false,intersectionRatio:0}]);
for (const extra of [{detail: 0}, {metaKey: true}, {ctrlKey: true}, {shiftKey: true}, {altKey: true}]) {
  assert.equal(click(cards[2], false, extra), false, 'Keyboard and modified link navigation stay native');
  assert(!cards[2].state.has('is-active'));
}
mobile = false;
assert.equal(click(cards[0]), false, 'Desktop links retain normal click navigation');
assert(!cards[0].state.has('is-active'));
intersect([{target:cards[0],isIntersecting:true,intersectionRatio:.8}]);assert(!cards[0].state.has('is-active'),'Desktop visibility still uses hover and focus');
mobile=true;context.window={};vm.runInNewContext(code+'\ninitLuxVisionCards();',context);
assert.equal(click(cards[0]),true);assert.equal(click(cards[1]),true);assert(!cards[0].state.has('is-active') && cards[1].state.has('is-active'),'Fallback tapping still switches cards');
cards[1].listeners.focusout();assert(!cards[1].state.has('is-active'),'Tap and blur remain available without IntersectionObserver');
console.log('PASS viewport enter, exit, re-entry, action navigation, tap fallback and desktop/keyboard/modified-link preservation.');
