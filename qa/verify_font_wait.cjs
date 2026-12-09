const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const code = fs.readFileSync('theme/assets/js/chinese-font-wait.js', 'utf8')
  .replace('__LUXUREAT_FONT_REQUESTS__', JSON.stringify([['700 16px "KingHwa Page Critical"', '虚构测试']]));
function run(mode) {
  const classes = new Set(), timers = new Map(), calls = [];
  let resolve;
  const document = { documentElement: { classList: {
    add: value => classes.add(value), remove: value => classes.delete(value)
  } } };
  if (mode !== 'unsupported') document.fonts = { load(font, text) {
    calls.push({font, text});
    if (mode === 'throw') throw Error('Font API failed');
    if (mode === 'reject') return Promise.reject(Error('Font unavailable'));
    if (mode === 'slow') return new Promise(done => { resolve = done; });
    return Promise.resolve([]);
  } };
  vm.runInNewContext(code, {document, setTimeout(fn, delay) {
    assert.equal(delay, 250); timers.set(1, fn); return 1;
  }, clearTimeout(id) { timers.delete(id); }});
  return {classes, timers, calls, finish: () => resolve([])};
}
(async () => {
  const success = run('success');
  assert(success.classes.has('lux-font-pending'));
  await new Promise(setImmediate);
  assert.equal(success.classes.size, 0); assert.equal(success.timers.size, 0);
  assert.equal(success.calls[0].text, '虚构测试');
  for (const mode of ['reject', 'throw', 'unsupported']) {
    const result = run(mode); await new Promise(setImmediate);
    assert.equal(result.classes.size, 0, mode + ' must not hide headings');
  }
  const slow = run('slow');
  assert(slow.classes.has('lux-font-pending'));
  slow.timers.get(1)(); assert.equal(slow.classes.size, 0, 'Timeout releases the heading');
  slow.finish(); await new Promise(setImmediate); assert.equal(slow.classes.size, 0);
  assert(!code.includes('document.fonts.ready'), 'Do not wait for unrelated fonts');
  console.log('PASS heading-only font gate: success, rejection, API failure, unsupported browser and 250 ms deadline; font loading mocked.');
})().catch(error => { console.error(error); process.exitCode = 1; });
