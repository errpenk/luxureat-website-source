const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('theme/assets/js/journal.js', 'utf8');
const start = source.indexOf('  const renderEvent = async');
const renderer = source.slice(start, source.indexOf('  const renderBrandNews =', start));
const record = {source: 'event-one', lang: 'en', kind: 'event', cmsHtml: '<section><h3>Current WP heading</h3><p>Current prose</p></section><blockquote>Current quote</blockquote>', event: {id: 'event-one', previewImage: 'cover.webp', en: {articleTitle: 'Current WP title', subtitle: 'Event subtitle', intro: 'Event intro'}}};
async function run({value = record, ok = true, cancel = false, missingIndex = false} = {}) {
  const context = {enterView() {}, showReaderLoading: () => {}, readerRequest: 0, events: missingIndex ? [] : [{id: 'event-one', en: {sections: [['Forbidden old heading', 'Old prose']], quote: 'Forbidden old quote'}}], window: {LUXUREAT_WP_CONTENT: '/wp-json/luxureat/v1/content/'}, lang: 'en', body: {innerHTML: ''}, labels: () => ({}), escapeHtml: s => s, shown: 0, showReader: () => {context.shown++;}, fetch: async (url, options) => {context.call = {url, options}; if (cancel) context.readerRequest++; return {ok, json: async () => value};}};
  Object.assign(context, {brandNews: [], galleryItems: [], location: {pathname: '/en/brand/'}, history: {replaceState() {}}, eventHref: id => '#event-' + id, formatTitle: s => s});
  vm.createContext(context);
  vm.runInContext(fs.readFileSync('theme/assets/js/event-utils.js', 'utf8'), context);
  vm.runInContext(renderer + '\nglobalThis.render = renderEvent;', context);
  await context.render('event-one');
  return context;
}
(async () => {
  const result = await run(); assert.equal(result.shown, 1); assert(result.body.innerHTML.includes(record.cmsHtml)); assert.equal(result.call.url, '/wp-json/luxureat/v1/content/event/en/event-one');
  assert.match(result.body.innerHTML, /lux-event-reader-intro[\s\S]*Current WP title[\s\S]*Event subtitle[\s\S]*Event intro[\s\S]*<\/header>/);
  assert.match(result.body.innerHTML, /lux-event-reader-article">\s*<figure><img [^>]*src="cover\.webp"/);
  const future = await run({value: {...record, event: {...record.event, startDate: '2999-01-01', endDate: '2999-01-02'}}});
  assert.match(future.body.innerHTML, /Upcoming exhibition/);
  assert.doesNotMatch(future.body.innerHTML, /Event Journal/);
  const empty = await run({value: {...record, cmsHtml: ''}}); assert.equal(empty.shown, 1); assert.doesNotMatch(empty.body.innerHTML, /Current prose|Old prose|Old quote/);
  const direct = await run({missingIndex: true}); assert.equal(direct.shown, 1, 'A direct WP event hash must work without a stale theme index record');
  for (const options of [{ok: false}, {value: {...record, lang: 'zh'}}, {value: {...record, event: {id: 'other', en: {}}}}, {value: {...record, cmsHtml: null}}]) {
    const failed = await run(options); assert.equal(failed.shown, 1); assert(failed.body.innerHTML.includes('Retry') && !failed.body.innerHTML.includes('Old prose'));
  }
  const cancelled = await run({cancel: true}); assert.equal(cancelled.shown, 0); assert.equal(cancelled.body.innerHTML, '');
  console.log('PASS event lazy native body/quote/video, direct hashes, intentional empty body, strict public identity, cancelled responses and retryable failure without reload loops or old-copy fallback.');
})().catch(error => {console.error(error);process.exitCode = 1;});
