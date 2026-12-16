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

// Vision links keep the caption outside the preview, and the same tap target opens a document.
const links = cards.slice(0, 2);
const states = new Set(), handlers = {}, attrs = {};
const heading = {textContent:'Sample', setAttribute() {}};
const copy = {setAttribute() {}};
const control = {
  setAttribute(name, value) {attrs[name] = value;}, getAttribute(name) {return attrs[name];},
  addEventListener(name, callback) {handlers[name] = callback;},
};
const tile = {
  querySelector(selector) {return selector === 'h2' ? heading : selector === 'p' ? copy : null;},
  append(element) {assert.equal(element, control);},
  classList: {add(key) {states.add(key);}, toggle(key, on) {on ? states.add(key) : states.delete(key);}},
};
c.document = {querySelectorAll: selector => selector.includes('.tc-item') ? links : [tile], createElement: () => control};
vm.runInContext('initVisionInteractions();', c);
touch = true;
assert.equal(click(links[0], 'action'), true);
assert.equal(click(links[0], 'action'), false);
assert.equal(click(links[1], 'action', 0), false);
assert.equal(attrs['aria-expanded'], 'false');
handlers.pointerenter({pointerType:'mouse'});
assert(!states.has('is-showing-copy'), 'A mouse in a narrow viewport cannot override the centered card');
touch = false;
handlers.pointerenter({pointerType:'mouse'});
assert(states.has('is-showing-copy'));
handlers.pointerleave({pointerType:'mouse'});
assert(!states.has('is-showing-copy'));
touch = true;
handlers.click({pointerType:'touch'});
assert.equal(attrs['aria-expanded'], 'true');
handlers.keydown({key:'Escape'});
assert.equal(attrs['aria-expanded'], 'false');
handlers.click({detail:0});
assert.equal(attrs['aria-expanded'], 'true');
handlers.blur();
assert.equal(attrs['aria-expanded'], 'false');
