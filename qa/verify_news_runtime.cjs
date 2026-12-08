const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/journal.js', 'utf8');
const renderer = source.slice(source.indexOf('  const renderBrandNews ='), source.indexOf('\n  const open ='));
async function run(record, {ok = true, cancel = false} = {}) {
  const calls = [], navigations = [];
  const context = {
    window: {LUXUREAT_WP_CONTENT: '/wp-json/luxureat/v1/content/'},
    brandNews: [{id: 'news-test', en: {title: 'Index title', opening: ['Forbidden theme body'], sections: []}}],
    lang: 'en', events: [], showReaderLoading: () => {}, readerRequest: 0, currentId: '', stack: [], archiveOrigin: false,
    labels: () => ({}), newsHref: id => '/en/news/' + id + '/',
    escapeHtml: value => String(value ?? ''), formatTitle: value => value,
    body: {innerHTML: '', querySelectorAll: () => []},
    history: {replaceState() {}}, location: {assign: url => navigations.push(url)},
    showReader: () => { context.shown = true; },
    showReaderError: (title,id,kind)=>{context.error={title,id,kind};},
    fetch: async (url, options) => {
      calls.push({url, options});
      if (cancel) context.readerRequest++;
      return {ok, json: async () => record};
    },
  };
  vm.createContext(context);
  vm.runInContext(renderer + '\nglobalThis.render = renderBrandNews;', context);
  await context.render('news-test');
  return {context, calls, navigations};
}
(async () => {
  const record = {source: 'news-test', kind: 'news', lang: 'en', title: 'Current WP title', intro: 'Edited summary', cmsHtml: '<p>Edited body</p>', displayDate: 'December 7, 2026', category: 'Current category', author: 'Current author', sourceLabel: 'Publisher', sourceUrl: 'https://publisher.test/', cardImage: 'https://example.test/cover.webp'};
  const result = await run(record);
  assert.equal(result.calls[0].url, '/wp-json/luxureat/v1/content/news/en/news-test');
  assert.equal(result.context.shown, true);
  assert(result.context.body.innerHTML.includes(record.cmsHtml));
  assert(result.context.body.innerHTML.includes('Publisher'));
  assert(!result.context.body.innerHTML.includes('Forbidden theme body'));
  await result.context.render('news-test');
  assert.equal(result.calls.length, 2, 'Reopening cached news must fetch the current public record again');
  result.context.shown = false;
  result.context.fetch = async () => ({ok: false});
  await result.context.render('news-test');
  assert.equal(result.navigations.length, 0, 'Unpublished news must stay in the dialog without showing a cached body');
  assert.equal(result.context.error.kind, 'news');
  assert.equal(result.context.shown, false, 'A cached body cannot bypass a failed public read');
  const empty = await run({...record, cmsHtml: ''});
  assert.equal(empty.context.shown, true);
  assert(!empty.context.body.innerHTML.includes('Forbidden theme body'));
  for (const [value, options] of [[record, {ok: false}], [{...record, source: 'other'}, {}], [{...record, lang: 'zh'}, {}], [{...record, cmsHtml: null}, {}]]) {
    const failed = await run(value, options);
    assert.equal(failed.context.shown, undefined);
    assert.deepEqual(failed.navigations, []);
    assert.equal(failed.context.error.id, 'news-test');
    assert.equal(failed.context.body.innerHTML, '');
  }
  const cancelled = await run(record, {cancel: true});
  assert.equal(cancelled.context.shown, undefined, 'Late news request must not replace another reader or reopen a closed reader');
  assert.deepEqual(cancelled.navigations, []);
  console.log('PASS news lazy WordPress body, current fields, intentional empty body, identity/language/failure handling and cancelled reads.');
})().catch(error => { console.error(error); process.exitCode = 1; });
