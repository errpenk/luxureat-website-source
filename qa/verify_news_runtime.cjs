const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/journal.js', 'utf8');
const renderer = source.slice(source.indexOf('const luxBlogDraws'), source.indexOf('async function initLuxReader')) + source.slice(source.indexOf('  const renderBrandNews ='), source.indexOf('\n  const open ='));
async function run(record, {ok = true, cancel = false} = {}) {
  const calls = [], navigations = [];
  const context = {
    window: {LUXUREAT_WP_CONTENT: '/wp-json/luxureat/v1/content/'},
    brandNews: [{id: 'news-test', en: {title: 'Index title', opening: ['Forbidden theme body'], sections: []}}],
    returnPosition: null, lang: 'en', events: [], enterView() {}, showReaderLoading: () => {}, readerRequest: 0, currentId: '', stack: [], archiveOrigin: false,
    labels: () => ({}), newsHref: id => '/en/news/' + id + '/',
    escapeHtml: value => String(value ?? ''), formatTitle: value => value,
    body: {innerHTML: '', querySelectorAll: () => []},
    setReaderHash() {}, history: {replaceState() {}}, location: {assign: url => navigations.push(url)},
    showReader: () => { context.shown = true; },
    showReaderError: (title,id,kind)=>{context.error={title,id,kind};},
    fetch: async (url, options) => {
      calls.push({url, options});
      if (cancel) context.readerRequest++;
      return {ok, json: async () => record};
    },
  };
  context.brandNews.push({id: 'foreign', zh: {title: 'Other language'}});
  for (const id of ['one', 'two', 'three', 'four', 'four']) context.brandNews.push({id, en: {title: id}});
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
  assert.match(result.context.body.innerHTML, /<figure class="lux-brand-news-hero">.*cover\.webp.*<\/figure>\s*<div class="lux-brand-news-sheet">\s*<header>/);
  assert.match(result.context.body.innerHTML, /lux-brand-news-meta[\s\S]*Current WP title[\s\S]*lux-brand-news-intro">Edited summary/);
  const suggestions = () => [...result.context.body.innerHTML.matchAll(/data-news-open="([^"]+)"/g)].map(m => m[1]);
  const first = suggestions();
  assert.equal(first.length, 3);
  assert.equal(new Set(first).size, 3);
  assert(first.every(id => ['one', 'two', 'three', 'four'].includes(id)));
  const noCover = await run({...record, cardImage: ''});
  assert.doesNotMatch(noCover.context.body.innerHTML, /lux-brand-news-hero|src=""/);
  assert(result.context.body.innerHTML.includes(record.cmsHtml));
  assert(result.context.body.innerHTML.includes('Publisher'));
  assert(!result.context.body.innerHTML.includes('Forbidden theme body'));
  await result.context.render('news-test');
  assert.equal(result.calls.length, 2, 'Reopening cached news must fetch the current public record again');
  const reopened = suggestions();
  assert.notDeepEqual(reopened, first);
  await result.context.render('news-test', false, true);
  assert.deepEqual(suggestions(), reopened);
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
  const linkSource = fs.readFileSync('theme/assets/js/content-links.js', 'utf8');
  const paragraphStyling = linkSource.slice(linkSource.indexOf('const styleLuxEditorialLinks ='), linkSource.indexOf('  const links =')) + '}; styleLuxEditorialLinks();';
  const paragraph = textContent => {
    const node = {textContent, marked: false};
    node.classList = {toggle(name, active) {assert.equal(name, 'lux-further-reading'); node.marked = active;}};
    return node;
  };
  const paragraphs = ['  延伸阅读：Example', 'Further reading: Example', 'FURTHER READING：Example', 'Ordinary article text', 'Mentioning further reading within a sentence'].map(paragraph);
  vm.runInNewContext(paragraphStyling, {document: {querySelectorAll: selector => {
    assert.equal(selector, '.lux-brand-news-copy p, .lux-reader-copy p, .lux-cms-prose p, .lux-event-reader-copy p'); return paragraphs;
  }}});
  assert.deepEqual(paragraphs.map(p => p.marked), [true, true, true, false, false], 'News, seasonal, story and CMS reference paragraphs get consistent spacing regardless of the previous text, quote or media block');
  const addedParagraph = paragraph('延伸阅读：Late-loaded reference');
  addedParagraph.matches = () => true; addedParagraph.querySelectorAll = () => [];
  vm.runInNewContext(paragraphStyling, {document: addedParagraph});
  assert(addedParagraph.marked, 'A dynamically inserted reference paragraph is styled when it is the observed root');
  console.log('PASS news lazy WordPress body, current fields, intentional empty body, identity/language/failure handling and cancelled reads.');
})().catch(error => { console.error(error); process.exitCode = 1; });
