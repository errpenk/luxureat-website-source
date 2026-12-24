const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/products.js', 'utf8');
// The product gallery and actions share one grid under the common reader header.
const hero = source.slice(source.indexOf('<section class="lux-product-hero">'), source.indexOf('\n        ${mediaRow}'));
assert.match(hero, /product\.trailHtml[\s\S]*lux-product-gallery[\s\S]*lux-product-summary[\s\S]*id="lux-product-title"[\s\S]*lux-product-purchase/);
assert.match(hero, /lux-product-price\$\{product.catalogOnly \? " is-inquiry" : ""\}/);
assert.doesNotMatch(hero, /lux-reader-hero/);
assert.match(hero, /data-product-formats[\s\S]*class="lux-product-purchase"[\s\S]*class="lux-product-downloads"/);
assert(!hero.slice(0, hero.indexOf('class="lux-product-purchase"')).includes('lux-product-downloads'));
// Exercise the real URL builder, format-change handler and receiving quote form together.
const quoteCode = source.slice(source.indexOf('const luxQuoteDetails'), source.indexOf('function renderLuxProductCatalog'));
const core = fs.readFileSync('theme/assets/js/core.js', 'utf8');
const formatCode = core.slice(core.indexOf('document.addEventListener("change",'), core.indexOf('const luxIsMobile'));
const brand = fs.readFileSync('theme/assets/js/brand.js', 'utf8');
const prefillCode = brand.slice(brand.indexOf('  if (field("product_industry")) {'), brand.indexOf('  const shake ='));
for (const lang of ['zh', 'en']) {
  const base = `https://example.test/${lang === 'zh' ? '' : 'en/'}cooperation/`;
  const context = {URL, URLSearchParams, location: {href: 'https://example.test/product/'}, document: {documentElement: {lang}, querySelector: () => ({href: base})}};
  vm.runInNewContext(quoteCode + '\nthis.quoteHref = luxQuoteHref;', context);
  const product = {title: 'Current & "quoted" product', sku: 'TEST<&001', unit: '125 g', formats: [{id:'small', label:'Small 25 g'}, {id:'large', label:'Large 125 g'}], defaultFormat: 'large'};
  const href = context.quoteHref(product);
  assert.equal(new URL(href).pathname, new URL(base).pathname);
  assert.equal(new URL(href).search, '');
  assert.equal(new URLSearchParams(new URL(href).hash.slice(1)).get('sku'), product.sku);
  assert.equal(new URLSearchParams(new URL(href).hash.slice(1)).get('format'), 'Large 125 g');
  assert.equal(new URLSearchParams(new URL(href).hash.slice(1)).get('product'), 'Current & "quoted" product · SKU: TEST<&001 · Large 125 g');
  assert.equal(context.quoteHref(), base + '#inquiry');
  assert.equal(new URLSearchParams(new URL(context.quoteHref({title: 'Current', unit: '125 g'})).hash.slice(1)).get('product'), 'Current · 125 g');
  for (const alternate of ['', ' (' + 'a'.repeat(115) + ')']) {
    const compact = context.quoteHref({title: 'Current' + alternate + ' · 125\u00a0g', sku: 'TEST-001', unit: '125 g'});
    const values = new URLSearchParams(new URL(compact).hash.slice(1));
    assert.equal(values.get('product'), 'Current · 125 g · SKU: TEST-001');
    assert.equal(values.get('sku'), 'TEST-001');
    assert.equal(values.get('format'), '125 g');
  }
  const quote = {href, dataset: {productQuote: 'Current & "quoted" product · SKU: TEST<&001'}};
  let change;
  const details = {};
  const summary = {querySelector: (selector) => selector.includes('quote-link') ? quote : {textContent: product.title}};
  const select = {selectedOptions: [{textContent: 'Small 25 g', dataset: {details: 'Current packaging details'}}], closest: (selector) => selector === '[data-product-formats]' ? {querySelector: () => details} : summary};
  vm.runInNewContext(formatCode, {URL, URLSearchParams, document: {addEventListener: (name, callback) => {change = callback;}}});
  change({target: {closest: () => select}});
  assert.equal(details.textContent, 'Current packaging details');
  assert.equal(new URLSearchParams(new URL(quote.href).hash.slice(1)).get('sku'), product.sku);
  assert.equal(new URLSearchParams(new URL(quote.href).hash.slice(1)).get('format'), 'Small 25 g');
  const input = {value: ''}; let scrolled = '';
  vm.runInNewContext(prefillCode, {URLSearchParams, location: {hash: new URL(quote.href).hash, search: ''}, isQuoteForm: true, field: () => input, document: {getElementById: (id) => ({scrollIntoView: () => {scrolled = id;}})}});
  assert.equal(input.value, 'Current & "quoted" product · SKU: TEST<&001 · Small 25 g');
  assert.equal(scrolled, 'inquiry');
}

const loader = source.slice(source.indexOf('  let detailRequest ='), source.indexOf('    const labels = copy();', source.indexOf('  let detailRequest =')));
const close = source.slice(source.indexOf('  const close = () => {', source.indexOf('  let detailRequest =')), source.indexOf('\n  window.addEventListener("resize", syncRecentNav)'));
const listeners = source.slice(source.indexOf('  window.addEventListener("popstate",'), source.indexOf('\n  const initialId ='));
const product = {id: 'current', title: 'Index title', bodySlots: {proseHtml: 'Old cached body', facts: []}};
const record = {source: 'en-current', lang: 'en', kind: 'product', product: {id: 'current', title: 'Current WP title', bodySlots: {proseHtml: '', facts: []}}};
function harness({response = record, ok = true, pending = false} = {}) {
  const navigations = [], calls = [], events = {};
  const context = {
    AbortController, products: {'en-current': structuredClone(product)}, lang: 'en',
    body: {innerHTML:'',focus(){}}, backButton:{},closeButton:{},copy:()=>({close:'Close'}),localized:(zh,en)=>en,luxEscapeProductHtml:s=>String(s),
    window: {LUXUREAT_WP_CONTENT: '/wp-json/luxureat/v1/content/', luxCloseLinkedPage: panel => { if (!context.linked) return false; context.closePanel = panel; return true; }, addEventListener: (key, fn) => {events[key] = fn;}},
    document: {body: {classList: {add() {}, remove() {}}}, addEventListener: (key, fn) => {events[key] = fn;}},
    location: {assign: url => navigations.push(url), hash: '', pathname: '/en/product/', search: ''}, history: {replaceState() {}},
    detail: {hidden: true, querySelector: selector => selector === '.lux-product-stage video' ? null : {hidden: true}}, imageLightbox: {open: false},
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
    assert.equal(test.calls[0].options.signal.aborted, true, 'Closing a product stops automatic retries');
    test.context.resolve(); await run;
    assert.equal(test.context.shown, 0, 'Back/Escape during loading must cancel the hidden reader request');
    assert.deepEqual(test.navigations, []);
    assert.equal(test.context.closePanel, undefined, 'Cancelling an unopened product must leave other internal navigation alone');
    assert.equal(test.context.products['en-current'].title, 'Index title', 'Cancelled response must not mutate the index');
  }
  const linked = harness();
  linked.context.linked = true;
  linked.context.detail.hidden = false;
  linked.events.keydown({key: "Escape"});
  assert.equal(linked.context.closePanel, "product");
  assert.equal(linked.context.detail.hidden, false);
  linked.context.closePanel = undefined;
  linked.events.popstate({});
  assert.equal(linked.context.closePanel, undefined);
  assert.equal(linked.context.detail.hidden, true);
  const race = harness({pending: true});
  const first = race.context.render('en-current', true), resolveFirst = race.context.resolve;
  const second = race.context.render('en-current', true), resolveSecond = race.context.resolve;
  assert.equal(race.calls[0].options.signal.aborted, true);
  assert.equal(race.calls[1].options.signal.aborted, false);
  resolveSecond(); await second; resolveFirst(); await first;
  assert.equal(race.context.shown, 1, 'Only the latest request may open the reader');
  console.log('PASS product own-key lookup and safe JSON merge, lazy WP reads, current status on reopening, intentional empty body, strict identity, failure/retry, Back/Escape cancellation and late-response ordering.');
})().catch(error => {console.error(error); process.exitCode = 1;});

// The preview measures the first faded row, without changing the table or its row groups.
const overview = source.slice(source.indexOf('function luxBindProductOverview('), source.indexOf('function initLuxProductDetails('));
for (const lang of ['zh', 'en']) {
  const rows = Array.from({length: 5}, () => ({offsetTop: 290}));
  const viewport = {style: {setProperty(key, value) { this[key] = value; }}, classList: {toggle() {}}, append(node) { assert.equal(node, table); }};
  const toggle = {setAttribute(key, value) { this[key] = value; }, getAttribute(key) { return this[key]; }, addEventListener(key, fn) { this[key] = fn; }};
  const jump = new EventTarget();
  let resize, returned = false;
  const table = {isConnected: true, parentElement: {scrollIntoView() { returned = true; }},
    querySelectorAll: () => rows, before(view, button) { assert.equal(view, viewport); assert.equal(button, toggle); }};
  const body = {querySelector: key => key === '.lux-product-summary-table > table' ? table : jump};
  const context = {location: {hash: '#lux-product-information'}, document: {createElement: tag => tag === 'button' ? toggle : viewport},
    ResizeObserver: class { constructor(fn) { resize = fn; } observe(node) { assert.equal(node, table); } }};
  vm.runInNewContext(overview, context);
  context.luxBindProductOverview(body, lang);
  assert.equal(toggle.click, undefined, 'Short tables stay fully visible');
  rows.push({offsetTop: 380});
  context.luxBindProductOverview(body, lang);
  resize();
  assert.equal(viewport.style['--preview-height'], '290px');
  rows[4].offsetTop = 426;
  resize();
  assert.equal(viewport.style['--preview-height'], '426px');
  assert.deepEqual(rows.map(row => !!row.inert), [false, false, false, false, true, true]);
  assert.equal(toggle['aria-controls'], viewport.id);
  assert.match(toggle['aria-label'], lang === 'zh' ? /展开/ : /Expand/);
  assert.equal(toggle['aria-expanded'], 'false', 'A direct link to the overview starts collapsed');
  jump.dispatchEvent(new Event('click'));
  assert.equal(toggle['aria-expanded'], 'false', 'Jumping to the preview must not expand it');
  toggle.click();
  assert.equal(toggle['aria-expanded'], 'true');
  assert.match(toggle['aria-label'], lang === 'zh' ? /收起/ : /Collapse/);
  assert(!rows.some(row => row.inert));
  jump.dispatchEvent(new Event('click'));
  assert.equal(toggle['aria-expanded'], 'true', 'Jumping preserves a manually expanded overview');
  toggle.click();
  assert(returned && toggle['aria-expanded'] === 'false');
}

const jumpStart = source.indexOf('  detail.addEventListener("click", (event) => {', source.indexOf('function initLuxProductDetails()'));
const jumpEnd = source.indexOf('    const productBack =', jumpStart);
for (const reduced of [false, true]) for (const target of ["#lux-product-information", "#lux-product-faq", "#lux-product-label"]) {
  let click, prevented=false, scroll, focused;
  const context={detail:{addEventListener:(type,fn)=>{click=fn;}},body:{querySelector:selector=>{assert.equal(selector,target);return {scrollIntoView:options=>{scroll=options;},focus:options=>{focused=options;}};}},matchMedia:()=>({matches:reduced})};
  vm.runInNewContext(source.slice(jumpStart,jumpEnd)+'  });',context);
  click({target:{closest:()=>({getAttribute:()=>target})},preventDefault(){prevented=true;}});
  assert(prevented && scroll.block==='start' && scroll.behavior===(reduced?'auto':'smooth') && focused.preventScroll, 'Summary jumps stay inside the current popup and respect reduced motion');
}

const blockStart=source.indexOf('    const summaryBlock =');
const blockEnd=source.indexOf("    const template = document.createElement('template');",blockStart);
for (const summaryHtml of ['', '<section id="lux-product-information">Authored table</section>']) {
 const c={product:{bodySlots:{summaryHtml}}};vm.runInNewContext(source.slice(blockStart,blockEnd)+'\nglobalThis.block=summaryBlock;',c);
 assert.equal(Boolean(c.block),Boolean(summaryHtml));
 if(summaryHtml)assert(c.block.startsWith('<hr class="lux-product-summary-rule"><section class="lux-product-summary-block">') && c.block.includes(summaryHtml));
}

const linkStart = source.indexOf('    const jump = (target, full, short)');
const linkEnd = source.indexOf('    const documentSuffix', linkStart);
for (const summaryHtml of ['', '<section id="lux-product-information"><figure id="lux-product-label"></figure></section>'])
for (const faqHtml of ['', '<section id="lux-product-faq">Current questions</section>']) {
  const context = {product:{bodySlots:{summaryHtml, faqHtml}}, localized:zh=>zh};
  vm.runInNewContext(source.slice(linkStart,linkEnd)+source.slice(blockStart,blockEnd)+'\nglobalThis.result=[summaryLink,summaryBlock];',context);
  const [links,block] = context.result;
  assert.equal(links.includes('#lux-product-faq'), !!faqHtml);
  assert.equal((block.match(/lux-product-summary-rule/g)||[]).length, summaryHtml ? 1 : 0);
  if (faqHtml) {
    if (summaryHtml) assert.match(links, /#lux-product-information.*#lux-product-label.*#lux-product-faq/);
    assert(block.endsWith(faqHtml + '</section>'));
  }
}

// Both readers share selection rules. Fix the random draws for deterministic comparisons.
(async () => {
  for (const lang of ['zh', 'en']) {
    const current = lang + '-current';
    const items = Object.fromEntries(['current', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'same-series', 'another-match'].map(id =>
      [lang + '-' + id, {id, title: 'Sample <' + id + '>', catalogOnly: true, thumbnail:'/sample.webp',
        series: ['current', 'same-series', 'another-match'].includes(id) ? 'matching' : ''}]));
    items[(lang === 'zh' ? 'en' : 'zh') + '-other'] = {id:'other',title:'Wrong language'};
    items[lang + '-invalid'] = {id:'different',title:'Invalid product'};
    let calls = 0;
    let draw = 0;
    const context = {Math: Object.assign(Object.create(Math), {random: () => draw}), window:{LUXUREAT_SHARED:{catalogEndpoint:'/catalog/' + lang + '/'}},
      fetch:async (url, options) => {
        assert.equal(url, '/catalog/' + lang + '/products');
        assert.equal(options.cache, 'no-store');
        return {ok:++calls > 1, json:async()=>({products:items})};
      }};
    vm.runInNewContext(source.slice(0,source.indexOf('const luxQuoteDetails')) +
      source.slice(source.indexOf('let luxProductIndexRequest'), source.indexOf('function luxBindRecentNav')), context);
    await assert.rejects(context.luxLoadProductIndex(lang));
    const [products, again] = await Promise.all([context.luxLoadProductIndex(lang), context.luxLoadProductIndex(lang)]);
    assert.equal(products, again);
    assert.equal(calls, 2, 'Retry succeeds and concurrent readers share the same request');
    assert.equal(Object.keys(products).length, 14);
    const render = standalone => context.luxProductRecommendations(products, current, products[current], lang,
      {recent:'More',detail:'Details',add:'Buy'}, standalone);
    const page = render(true), modal = render(false);
    assert.equal(modal.replace(/ data-product-open="[^"]+"/g,''), page);
    assert(modal.includes('data-product-open="' + lang + '-same-series"'));
    assert.equal((page.match(/class="lux-product-recent-card"/g)||[]).length, 10);
    assert.equal((page.match(/class="lux-product-price is-inquiry"/g)||[]).length, 10);
    assert(page.includes('href="' + (lang === 'zh' ? '' : '/en') + '/product/same-series/"'));
    const ids = html => Array.from(html.matchAll(/class="lux-product-recent-media" href="(?:\/en)?\/product\/([^/]+)\/"/g), m => m[1]);
    const first = ids(page);
    assert.equal(new Set(first).size, 10);
    assert.deepEqual(first.slice(0, 2), ['another-match', 'same-series']);
    draw = 0.999;
    const next = ids(render(true));
    assert.deepEqual(next.slice(0, 2), ['same-series', 'another-match']);
    assert.notDeepEqual(first.slice(2).sort(), next.slice(2).sort());
    assert(!next.includes('current') && !next.includes('other') && !next.includes('different'));
    const target = products[current];
    const match = products[lang + '-same-series'];
    Object.assign(target, {series:'', category:'sample', brand:'group', typeKey:'sample-type'});
    Object.assign(match, {series:'', category:'sample', brand:'group', typeKey:'sample-type'});
    Object.assign(products[lang + '-one'], {category:'sample',brand:'other',typeKey:'other'});
    assert.equal(ids(render(false))[0], 'same-series');
    target.brand = match.brand = '';
    assert.equal(ids(render(true))[0], 'same-series');
    for (const item of Object.values(products)) Object.assign(item, {series:'large'});
    match.series = 'other';
    draw = 0;
    const full = ids(render(true));
    assert.equal(new Set(full).size, 10);
    assert(!full.includes('same-series') && !full.includes('current'));
    assert.deepEqual(ids(context.luxProductRecommendations({[current]:target,[lang + '-same-series']:match}, current,target,lang,{recent:'More',detail:'Details',add:'Buy'},true)), ['same-series']);
    assert(!page.includes('/current/') && !page.includes('<same-series>'));
    assert.equal(context.luxProductRecommendations({[current]:products[current]},current,products[current],lang,{},true),'');
  }
  console.log('PASS product recommendations, permalink links, language, identity, randomized series priority, inquiry styling and retry.');
})().catch(error=>{console.error(error);process.exitCode=1;});
