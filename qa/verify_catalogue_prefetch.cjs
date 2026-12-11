const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/import-export.js', 'utf8');
const block = source.slice(source.indexOf('  const loadCatalogueFrame ='), source.indexOf('  const activateCatalogueReader ='));
function harness(saveData = false, touch = true) {
  const calls = [], events = {}, observers = [];
  const classes=new Set(), frameEvents={};
  const frame={dataset:{src:'/uploads/current.pdf#view=FitH'},getAttribute:()=>frame.src,addEventListener:(name,fn)=>{frameEvents[name]=fn;}};
  const reader = {classList:{add:name=>classes.add(name),remove:name=>classes.delete(name),contains:name=>classes.has(name)},setAttribute:(name,value)=>{reader[name]=value;},querySelector: selector => selector === '[data-catalogue-toggle]' ? {setAttribute(){}} : frame, addEventListener: (name, fn) => {events[name] = fn;}};
  const context = {touchMode:{matches:touch},Set, URL, Error, location: {href: 'https://example.test/services/', origin: 'https://example.test'}, navigator: {connection: {saveData}}, catalogueReaders: [reader], window: {IntersectionObserver: true}, IntersectionObserver: class {constructor(fn, options) {this.callback = fn; this.options = options; observers.push(this);} observe() {} unobserve() {}}, fetch: (url, options) => {calls.push({url, options}); return Promise.resolve({ok: true, arrayBuffer: async () => new ArrayBuffer(8)});}};
  vm.runInNewContext(block, context);
  return {calls, events, observers, reader,frame,frameEvents,classes,context};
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
  const desktop = harness(false,false);
  vm.runInNewContext(source.slice(source.indexOf('  const activateCatalogueReader ='), source.indexOf('  catalogueReaders.forEach', source.indexOf('  const activateCatalogueReader ='))) + '\nglobalThis.activate=activateCatalogueReader;',desktop.context);
  desktop.observers[0].callback([{target:desktop.reader,isIntersecting:true}]);
  assert.equal(desktop.frame.src,'/uploads/current.pdf#view=FitH');assert.equal(desktop.frame.loading,'eager');assert.equal(desktop.calls.length,0,'Desktop warms the viewer itself without a duplicate fetch');
  desktop.context.activate(desktop.reader);assert(desktop.classes.has('is-loading')&&desktop.classes.has('is-active'));assert.equal(desktop.reader['aria-busy'],'true');
  desktop.frameEvents.load();assert(desktop.classes.has('is-ready')&&!desktop.classes.has('is-loading'));assert.equal(desktop.reader['aria-busy'],'false');
  desktop.events.pointerenter();assert.equal(desktop.calls.length,0);
  const desktopData = harness(true,false);assert.equal(desktopData.frame.src,undefined,'Save-Data does not load a viewer automatically');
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
