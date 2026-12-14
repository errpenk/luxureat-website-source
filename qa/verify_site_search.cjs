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
