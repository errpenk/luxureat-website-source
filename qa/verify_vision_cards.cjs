const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('theme/assets/js/core.js', 'utf8');
const code = source.slice(source.indexOf('function initLuxVisionCards()'), source.indexOf('function initLuxHomeServiceCards()'));
let mobile = true;
const cards = Array.from({length: 3}, () => {
  const state = new Set(), listeners = {};
  return {state, listeners, addEventListener(type, fn) {listeners[type] = fn;}, classList: {
    contains: key => state.has(key), remove: key => state.delete(key), toggle: (key, on) => on ? state.add(key) : state.delete(key),
  }};
});
const context = {document: {querySelectorAll(selector) {assert.equal(selector, '.lux-vision-page .direction-card-media'); return cards;}},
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
assert(!cards[0].state.has('is-active') && cards[1].state.has('is-active'), 'Only one card is revealed');
cards[1].listeners.focusout(); assert(!cards[1].state.has('is-active'));
for (const extra of [{detail: 0}, {metaKey: true}, {ctrlKey: true}, {shiftKey: true}, {altKey: true}]) {
  assert.equal(click(cards[2], false, extra), false, 'Keyboard and modified link navigation stay native');
  assert(!cards[2].state.has('is-active'));
}
mobile = false;
assert.equal(click(cards[0]), false, 'Desktop links retain normal click navigation');
assert(!cards[0].state.has('is-active'));
console.log('PASS vision first-tap preview, action-only navigation, card switching, blur reset and desktop/keyboard/modified-link preservation.');
