const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/import-export.js', 'utf8');
const block = source.slice(source.indexOf('  const warmedCatalogues ='), source.indexOf('  const activateCatalogueReader ='));
function harness(saveData = false) {
  const calls = [], events = {}, observers = [];
  const reader = {querySelector: () => ({dataset: {src: '/uploads/current.pdf#view=FitH'}}), addEventListener: (name, fn) => {events[name] = fn;}};
  const context = {Set, URL, Error, location: {href: 'https://example.test/services/', origin: 'https://example.test'}, navigator: {connection: {saveData}}, catalogueReaders: [reader], window: {IntersectionObserver: true}, IntersectionObserver: class {constructor(fn, options) {this.callback = fn; this.options = options; observers.push(this);} observe() {} unobserve() {}}, fetch: (url, options) => {calls.push({url, options}); return Promise.resolve({ok: true, arrayBuffer: async () => new ArrayBuffer(8)});}};
  vm.runInNewContext(block, context);
  return {calls, events, observers, reader};
}
(async () => {
  const h = harness();
  assert.equal(h.calls.length, 0, 'No PDF request before approaching a catalogue');
  h.observers[0].callback([{target: h.reader, isIntersecting: false}]);
  assert.equal(h.calls.length, 0);
  h.observers[0].callback([{target: h.reader, isIntersecting: true}]);
  h.events.pointerenter(); h.events.focusin();
  assert.equal(h.calls.length, 1, 'Viewport and intent prefetch share one request');
  assert.equal(h.calls[0].url, 'https://example.test/uploads/current.pdf');
  assert.equal(h.calls[0].options.priority, 'low');
  const phone = harness(true);
  assert.equal(phone.observers.length, 0, 'Save-Data skips automatic downloads');
  phone.events.focusin();
  assert.equal(phone.calls.length, 1, 'An explicit reading intent can still warm the PDF');
  const external = harness(); external.reader.querySelector = () => ({dataset: {src: 'https://external.test/document.pdf'}});
  external.events.pointerenter();assert.equal(external.calls.length, 0);
  await Promise.resolve();
  for (const file of ['theme/product-detail.php', 'theme/assets/js/products.js']) {
    const text = fs.readFileSync(file, 'utf8');
    assert(text.includes('View Product Overview Table'));
    assert(!text.includes('View product information table'));
  }
  console.log('PASS near-view and intent PDF warming, deduplication, Save-Data, same-origin restriction and exact overview link casing.');
})();
