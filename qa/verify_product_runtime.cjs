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
  for (const id of ['__proto__', 'constructor', 'prototype', 'toString', 'en-missing', 'en-inherited']) {
    const invalid = harness();
    Object.setPrototypeOf(invalid.context.products, {'en-inherited': structuredClone(product)});
    await invalid.context.render(id, true);
    assert.equal(invalid.calls.length, 0, 'Unknown or inherited product keys must never request or mutate detail data');
    assert.equal(invalid.context.shown, 0);
    assert.equal(invalid.context.detail.hidden, true);
  }
  const malicious = {...record, product: {...record.product, ...JSON.parse('{"__proto__":{"polluted":true}}')}};
  const safe = harness({response: malicious});
  const original = safe.context.products['en-current'];
  const prototype = Object.getPrototypeOf(original);
  await safe.context.render('en-current', true);
  const updated = safe.context.products['en-current'];
  assert.equal(safe.context.shown, 1, 'Valid detail fields still render with a prototype-like JSON key');
  assert.equal(updated.title, 'Current WP title');
  assert.equal(updated.bodySlots.proseHtml, '');
  assert.equal(Object.getPrototypeOf(original), prototype);
  assert.equal(original.title, 'Index title', 'Merge must not mutate the index object through its old reference');
  assert.equal(updated.polluted, undefined, 'JSON prototype keys must not become inherited properties');
  assert(Object.hasOwn(updated, '__proto__'), 'Spread retains JSON data without invoking the prototype setter');
  assert.equal(Object.prototype.polluted, undefined);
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
  console.log('PASS product own-key lookup and safe JSON merge, lazy WP reads, current status on reopening, intentional empty body, strict identity, failure/retry, Back/Escape cancellation and late-response ordering.');
})().catch(error => {console.error(error); process.exitCode = 1;});

const jumpStart = source.indexOf('  detail.addEventListener("click", (event) => {');
const jumpEnd = source.indexOf('    const productBack =', jumpStart);
for (const reduced of [false, true]) {
  let click, prevented=false, scroll, focused;
  const context={detail:{addEventListener:(type,fn)=>{click=fn;}},body:{querySelector:selector=>{assert.equal(selector,'#lux-product-information');return {scrollIntoView:options=>{scroll=options;},focus:options=>{focused=options;}};}},matchMedia:()=>({matches:reduced})};
  vm.runInNewContext(source.slice(jumpStart,jumpEnd)+'  });',context);
  click({target:{closest:()=>({})},preventDefault(){prevented=true;}});
  assert(prevented && scroll.block==='start' && scroll.behavior===(reduced?'auto':'smooth') && focused.preventScroll, 'Summary jumps stay inside the current popup and respect reduced motion');
}

const blockStart=source.indexOf('    const summaryBlock =');
const blockEnd=source.indexOf("    const template = document.createElement('template');",blockStart);
for (const summaryHtml of ['', '<section id="lux-product-information">Authored table</section>']) {
 const c={product:{bodySlots:{summaryHtml}}};vm.runInNewContext(source.slice(blockStart,blockEnd)+'\nglobalThis.block=summaryBlock;',c);
 assert.equal(Boolean(c.block),Boolean(summaryHtml));
 if(summaryHtml)assert(c.block.startsWith('<hr class="lux-product-summary-rule"><section class="lux-product-summary-block">') && c.block.includes(summaryHtml));
}
