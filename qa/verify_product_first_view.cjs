const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('.deploy/luxureat-static/assets/js/product-first-view.js', 'utf8');

function page(phone) {
  const events = {};
  const classes = new Set();
  const window = {
    addEventListener(type, cb) { events[type] = cb; },
    removeEventListener(type, cb) { assert.equal(events[type], cb); delete events[type]; }
  };
  const document = {...window, documentElement: {classList:{add: name => classes.add(name)}}};
  const timer = {};
  vm.runInNewContext(source, {
    window, document, matchMedia: query => ({matches: phone && query === '(max-width: 767px)'}),
    setTimeout(cb, ms) { assert(ms > 0 && ms <= 2000); timer.run = cb; return timer; },
    clearTimeout(id) { assert.equal(id, timer); delete timer.run; },
    queueMicrotask: cb => cb()
  });
  return {events, classes, timer, start:window.luxAfterProductHero};
}
assert.equal(page(false).start, undefined);
const hero = {matches: s => s === 'link[data-lux-product-hero]'};
for (const trigger of ['load', 'error', 'pointerdown', 'keydown', 'scroll', 'touchstart', 'timeout']) {
  const {events, classes, timer, start} = page(true);
  const started = [];
  start(() => started.push('fonts'));
  start(() => started.push('images'));
  events.load({target:{matches:() => false},type:'load'});
  assert.deepEqual(started, []);
  if (trigger === 'timeout') timer.run();
  else events[trigger]({target:hero,type:trigger});
  assert.deepEqual(started, ['fonts','images']);
  assert.equal(timer.run, undefined);
  assert.equal(classes.has('lux-hero-backup'), trigger === 'error');
  // A failure after a tap or timeout must still restore the source image.
  events.error?.({target:hero,type:'error'});
  assert.equal(classes.has('lux-hero-backup'), trigger !== 'load');
  start(() => started.push('late'));
  assert.deepEqual(started, ['fonts','images','late']);
  assert.deepEqual(Object.keys(events), []);
}
console.log('PASS product hero priority, recovery after network errors, interaction and timeout.');
