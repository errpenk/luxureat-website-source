const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('theme/assets/js/core.js', 'utf8');
const code = source.slice(source.indexOf('function initLuxHomeServiceCards()'), source.indexOf('document.addEventListener("DOMContentLoaded", () => {\n  initLuxHomeServiceCards();'));
let touch = true;
const cards = Array.from({length: 3}, () => {
  const state = new Set();
  const action = {};
  const listeners = {};
  const figure = {append(node) {assert.equal(node, action); this.action = node;}};
  return {state, figure, action, listeners, querySelector(selector) {return selector === 'figure' ? figure : figure.action ? null : action;}, addEventListener(type, fn) {listeners[type] = fn;}, classList: {
    contains: key => state.has(key), remove: key => state.delete(key), toggle: (key, on) => on ? state.add(key) : state.delete(key),
  }};
});
const c = {document: {querySelectorAll: () => cards}, matchMedia: () => ({matches: touch})};
vm.createContext(c); vm.runInContext(code + '\ninitLuxHomeServiceCards(); initLuxHomeServiceCards();', c);
function click(card, target, detail = 1) {
  let prevented = false;
  card.listeners.click({detail, target: {closest: s => s === 'figure' ? target !== 'caption' : target === 'action'}, preventDefault() {prevented = true;}});
  return prevented;
}
assert.ok(cards.every(card => card.figure.action === card.action));
assert.equal(click(cards[0], 'image'), true);
assert.ok(cards[0].state.has('is-active'));
assert.equal(click(cards[0], 'action'), false, 'Second tap on CTA navigates');
assert.equal(click(cards[0], 'image'), true, 'Tapping image outside CTA stays in preview');
assert.equal(click(cards[1], 'image'), true);
assert.ok(!cards[0].state.has('is-active') && cards[1].state.has('is-active'));
cards[1].listeners.focusout(); assert.ok(!cards[1].state.has('is-active'));
assert.equal(click(cards[0], 'caption'), false);
assert.equal(click(cards[0], 'image', 0), false, 'Keyboard activation navigates directly');
touch = false; assert.equal(click(cards[0], 'image'), false, 'Mouse navigation remains native');
console.log('PASS moved actions, idempotency, touch preview/navigation, keyboard and mouse.');
