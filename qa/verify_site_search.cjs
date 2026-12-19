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
assert.deepEqual(Array.from(api.matches(records, ['sample'])).map(item => item.title),
  ['sample product', 'sample launch', 'sample guide', 'other product', 'other']);
assert.deepEqual(Array.from(api.matches(records, ['sample', 'method'])).map(item => item.type), ['recipe']);
assert.equal(api.preview('一段完整的介绍。' + '更多资料'.repeat(30), true), '一段完整的介绍。');
assert.equal(api.preview('An introduction. ' + 'An extended description '.repeat(12), false), 'An introduction.');
assert.equal(api.preview('  One  short summary.  ', false), 'One short summary.');
assert.equal(api.preview('', true), '');
console.log('PASS matching titles before body mentions, full-text matches, title priority, date ties and sentence previews.');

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

const items = [
  {...record('product', 'Test sauce 250 g', '', 'test oil'), sku: 'A-250', unit: '250 g'},
  {...record('product', 'Test oil 50 g', '', '250 g'), sku: 'A-50', unit: '50 g', alias: 'Olio di prova'},
  record('recipe', 'Test sauce', '2020'),
  record('blog', 'Storing test oil', '2024'),
  record('recipe', 'Café', '2023'),
  {...record('page', 'Business', ''), href: '/en/cooperation/'},
];
const firstMatch = q => api.matches(items, q.split(' '))[0];
assert.equal(firstMatch('Test sauce'), items[2]);
assert.equal(firstMatch('Ａ-２５０'), items[0]);
assert.equal(firstMatch('test oil 50克'), items[1]);
assert.equal(firstMatch('test oil 50g'), items[1]);
assert.equal(firstMatch('test 50ml'), undefined);
assert.equal(firstMatch('test oil storage'), items[3]);
assert.equal(firstMatch('olio di prova'), items[1]);
assert.equal(firstMatch('cafe'), items[4]);
assert.equal(firstMatch('报价'), items[5]);
assert.equal(firstMatch('quote a-50'), items[1]);
