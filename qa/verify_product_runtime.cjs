const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/products.js', 'utf8');
const loader = source.slice(source.indexOf('  let detailRequest ='), source.indexOf('    if (push && !detail.hidden'));
const close = source.slice(source.indexOf('  const close = () => {', source.indexOf('  let detailRequest =')), source.indexOf('\n  window.addEventListener("resize", syncRecentNav)'));
const listeners = source.slice(source.indexOf('  window.addEventListener("popstate",'), source.indexOf('\n  const initialId ='));
const product = {id: 'current', title: 'Index title', bodySlots: {proseHtml: 'Old cached body', facts: []}};
const record = {source: 'en-current', lang: 'en', kind: 'product', product: {id: 'current', title: 'Current WP title', bodySlots: {proseHtml: '', facts: []}}};
function harness({response = record, ok = true, pending = false} = {}) {
  const navigations = [], calls = [], events = {};
  const context = {
    products: {'en-current': structuredClone(product)}, lang: 'en',
    body: {innerHTML:'',focus(){}}, backButton:{},closeButton:{},copy:()=>({close:'Close'}),localized:(zh,en)=>en,luxEscapeProductHtml:s=>String(s),
    window: {LUXUREAT_WP_CONTENT: '/wp-json/luxureat/v1/content/', LuxureatCloseInternalLink: () => {context.trailClosed = true;}, addEventListener: (key, fn) => {events[key] = fn;}},
    document: {body: {classList: {add() {}, remove() {}}}, addEventListener: (key, fn) => {events[key] = fn;}},
    location: {assign: url => navigations.push(url), hash: '', pathname: '/en/product/', search: ''}, history: {replaceState() {}},
    detail: {hidden: true, querySelector: () => ({hidden: true})}, imageLightbox: {open: false},
    openedByPush: false, currentProductId: '', productStack: [], shown: 0,
    fetch: (url, options) => {
      calls.push({url, options});
      const value = {ok, json: async () => response};
      if (!pending) return Promise.resolve(value);
      return new Promise(resolve => {context.resolve = () => resolve(value);});
    },
  };
  vm.createContext(context);
  vm.runInContext(loader + '\nshown++; };\n' + close + '\n' + listeners + '\nglobalThis.render = render;', context);
  return {context, calls, navigations, events};
}
(async () => {
  const passed = harness();
  await passed.context.render('en-current', true);
  assert.equal(passed.context.products['en-current'].title, 'Current WP title');
  assert.equal(passed.context.products['en-current'].bodySlots.proseHtml, '');
  assert.equal(passed.context.shown, 1);
  await passed.context.render('en-current', false);
  assert.equal(passed.calls.length, 2, 'Reopening must recheck current publication and body, even if a body is cached');
  assert.equal(passed.calls[0].url, '/wp-json/luxureat/v1/content/product/en/en-current');
  for (const [response, ok] of [[record, false], [{...record, source: 'other'}, true], [{...record, lang: 'zh'}, true], [{...record, product: {...record.product, bodySlots: {proseHtml: null, facts: []}}}, true]]) {
    const failed = harness({response, ok}); await failed.context.render('en-current', true);
    assert.equal(failed.context.shown, 0);
    assert.deepEqual(failed.navigations, []);
    assert.equal(failed.context.detail.hidden, false);
    assert(failed.context.body.innerHTML.includes('Retry') && !failed.context.body.innerHTML.includes('Old cached body'));
  }
  for (const event of ['popstate', 'keydown']) {
    const test = harness({pending: true});
    const run = test.context.render('en-current', true);
    test.events[event]({key: 'Escape'});
    test.context.resolve(); await run;
    assert.equal(test.context.shown, 0, 'Back/Escape during loading must cancel the hidden reader request');
    assert.deepEqual(test.navigations, []);
    assert.equal(test.context.trailClosed, undefined, 'Cancelling an unopened product must leave other internal navigation alone');
    assert.equal(test.context.products['en-current'].title, 'Index title', 'Cancelled response must not mutate the index');
  }
  const race = harness({pending: true});
  const first = race.context.render('en-current', true), resolveFirst = race.context.resolve;
  const second = race.context.render('en-current', true), resolveSecond = race.context.resolve;
  resolveSecond(); await second; resolveFirst(); await first;
  assert.equal(race.context.shown, 1, 'Only the latest request may open the reader');
  console.log('PASS product lazy WP reads, current status on reopening, intentional empty body, strict identity, in-dialog failure/retry, loading-dialog Back/Escape cancellation and late-response ordering.');
})().catch(error => {console.error(error); process.exitCode = 1;});
