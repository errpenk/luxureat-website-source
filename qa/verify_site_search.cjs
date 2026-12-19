const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/search.js', 'utf8');
const api = {};
vm.runInNewContext(source.slice(0, source.indexOf('(() => {')) + '\nthis.matches = luxSearchMatches; this.preview = luxSearchExcerpt;', api);
const record = (type, title, sortDate, text = '') => ({type, title, sortDate, searchText: title + ' ' + text});
const records = [
  record('blog', 'sample guide', '2025'),
  record('recipe', 'other', '', 'sample method'),
  record('product', 'other product', '', 'sample size'),
  record('product', 'sample product', ''),
  record('news', 'sample launch', '2026'),
  record('product', 'unrelated', ''),
];
assert.deepEqual(api.matches(records, ['sample']).map(item => item.title),
  ['sample product', 'other product', 'sample launch', 'sample guide', 'other']);
assert.deepEqual(api.matches(records, ['sample', 'method']).map(item => item.type), ['recipe']);
assert.equal(api.preview('一段完整的介绍。' + '更多资料'.repeat(30), true), '一段完整的介绍。');
assert.equal(api.preview('An introduction. ' + 'An extended description '.repeat(12), false), 'An introduction.');
assert.equal(api.preview('  One  short summary.  ', false), 'One short summary.');
assert.equal(api.preview('', true), '');
console.log('PASS matching products first, full-text matches, title priority, date ties and sentence previews.');

const core = fs.readFileSync('theme/assets/js/core.js', 'utf8');
vm.runInNewContext(core.slice(core.indexOf('function luxPageWindow('), core.indexOf('function luxCreatePagination(')), api);
for (const pages of [1, 2, 6, 9, 15, 25, 50]) {
  for (let slots = 5; slots <= 20; slots++) {
    for (let page = 1; page <= pages; page++) {
      const shown = api.luxPageWindow(page, pages, slots);
      assert.equal(shown.length, Math.min(slots, pages));
      assert.equal(shown[0], 1);
      assert.equal(shown.at(-1), pages);
      assert.ok(shown.includes(page));
      for (let i = 1; i < shown.length; i++) {
        if (shown[i] === null) assert.ok(shown[i + 1] > shown[i - 1] + 2);
        else if (shown[i - 1] !== null) assert.equal(shown[i], shown[i - 1] + 1);
      }
    }
  }
}
assert.equal(api.luxPageWindow(1, 25, 16).filter(Boolean).length, 15);
console.log('PASS responsive page ranges at the start, middle and end of search results.');

const paths = ['https://example.test/category/', '', 'https://example.test/category/page/3/?lang=en'];
const archive = {querySelectorAll: () => paths.map((href, i) => ({href, matches: () => i === 1}))};
let setup;
const env = {document: {querySelector: () => archive}, luxCreatePagination: (mount, config) => {
  assert.equal(mount, archive);
  setup = config;
}, location: {assign: href => { env.destination = href; }}};
vm.runInNewContext(core.slice(core.indexOf('function initLuxArchivePagination('), core.indexOf('function initLuxRecipePagination(')) + '\ninitLuxArchivePagination();', env);
assert.equal(setup.initialPage, 2);
assert.equal(setup.total(), 3);
assert.equal(setup.adjustable, false);
setup.navigate(3);
assert.equal(env.destination, paths[2]);
console.log('PASS archive paging through the exact links emitted by WordPress.');
