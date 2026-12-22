const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/core.js', 'utf8');
const code = source.slice(source.indexOf('function luxFirstVisit()'), source.indexOf('\n(() => {', source.indexOf('function luxWelcomeActive')));
const origin = 'https://example.test';
function tab(blocked = false) {
  const values = new Map();
  return (type = 'navigate', referrer = '') => vm.runInNewContext(code + '\nluxFirstVisit()', {
    document: {referrer}, location: {origin}, performance: {getEntriesByType: () => [{type}]},
    sessionStorage: {
      getItem(key) { if (blocked) throw Error('Disabled'); return values.get(key); },
      setItem(key, value) { values.set(key, value); }
    }
  });
}
const visit = tab();
assert.equal(visit(), true);
assert.equal(visit('reload'), false);
assert.equal(visit('navigate', origin + '/'), false);
assert.equal(visit(), false);
assert.equal(tab()(), true);
for (const blocked of [true, false]) {
  assert.equal(tab(blocked)('reload'), false);
  assert.equal(tab(blocked)('back_forward'), false);
  assert.equal(tab(blocked)('navigate', origin + '/page/'), false);
  assert.equal(tab(blocked)('navigate', 'https://other.test/'), true);
}
const active = vm.runInNewContext(code + '\nluxWelcomeActive');
const dates = {start: '2030-12-01T00:00:00+08:00', end: '2031-01-03T00:00:00+08:00'};
const start = Date.parse('2030-11-30T16:00:00Z'), end = Date.parse('2031-01-02T16:00:00Z');
assert.equal(active(dates, start - 1), false);
assert.equal(active(dates, start), true);
assert.equal(active(dates, end - 1), true);
assert.equal(active(dates, end), false);
assert.equal(active({}, start), false);
console.log('PASS welcome time zone, cutoff, first visit, reload, history, internal links and blocked storage.');
