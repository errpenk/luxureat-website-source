const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const script = fs.readFileSync('theme/assets/js/gallery.js', 'utf8');
const start = script.indexOf('  const albumPages =');
const code = script.slice(start, script.indexOf('  filterMatches();', start));
const paginate = vm.runInNewContext(code + '\nalbumPages');
const items = [6, 6, 6, 4].flatMap((n, eventId) =>
  Array.from({length: n}, (_, index) => ({eventId: String(eventId), id: eventId + '-' + index})));
for (const size of [10, 20, 24, 50, 100]) {
  const pages = Array.from(paginate(items, size));
  assert.equal(pages.length, size === 10 ? 3 : size === 20 ? 2 : 1);
  assert.deepEqual(pages.flat(2), items);
  assert.deepEqual(pages.flat().map(album => album.length), [6, 6, 6, 4]);
  for (const page of pages) assert.ok(page.flat().length <= size);
}
assert.equal(paginate([], 20).length, 0);
assert.deepEqual(Array.from(paginate(items.slice(0, 6), 4), page => page.flat().length), [4, 2]);
