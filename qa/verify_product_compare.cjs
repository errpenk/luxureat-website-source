const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('theme/assets/js/product-compare.js', 'utf8');
const compareCss = fs.readFileSync('theme/assets/css/product-compare.css', 'utf8');
const sharedCss = fs.readFileSync('theme/integration.css', 'utf8');
const readerLayer = Number(sharedCss.match(/\.lux-reader\s*\{[^}]*z-index:\s*(\d+)/)[1]);
const phoneLayer = Number(compareCss.match(/@media \(max-width: 640px\)\s*\{[^}]*\.lux-product-detail\.lux-reader[^}]*\.lux-compare-tray\s*\{[^}]*z-index:\s*(\d+)/)[1]);
assert(phoneLayer > readerLayer, 'The product reader must not intercept taps intended for the phone tray');
assert.match(compareCss, /@media \(min-width: 641px\)[^}]+data-product-page-reader[^}]+lux-tawk-placeholder[^}]+display: none/);
const extract = (start, end) => {const a=source.indexOf(start),b=source.indexOf(end,a);assert(a>=0&&b>a);return source.slice(a,b);};
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const base = {id:'sample',title:'Current Index Title',thumbnail:'/uploads/thumb.webp'};
const record = {source:'en-sample',lang:'en',kind:'product',product:{id:'sample',title:'Current Native Title',image:'/uploads/full.webp',bodySlots:{summaryHtml:'Current Authored Summary'}}};
async function load({response=record,ok=true,error}={}) {
  const calls=[];
  const context={products:{'en-sample':base},window:{LUXUREAT_WP_CONTENT:'/api/'},lang:'en',URL,location:{href:'https://example.test/en/product/'},encodeURIComponent,Error,
    overviewRows:html=>{assert.equal(html,'Current Authored Summary');return new Map([['flavour',{label:'Flavour',value:'Current Native Flavour',notes:[]}]]);},
    fetch:async(url,options)=>{calls.push({url,options});if(error)throw error;return {ok,json:async()=>response};}};
  vm.runInNewContext(extract('  const safeImage =','  const renderTable =')+'\nglobalThis.loadProduct=loadProduct;',context);
  return {value:await context.loadProduct('en-sample','signal'),calls};
}
(async()=>{
  const fresh=await load();assert.equal(fresh.value.title,'Current Native Title');assert.equal(fresh.value.image,'https://example.test/uploads/full.webp');assert.equal(fresh.calls[0].url,'/api/product/en/en-sample');assert.equal(fresh.calls[0].options.cache,'no-store');assert.equal(fresh.calls[0].options.signal,'signal');
  const firstCover=await load({response:{...record,product:{...record.product,gallery:['/uploads/first-cover.webp'],responsiveImages:{'https://example.test/uploads/first-cover.webp':{srcset:'https://example.test/uploads/first-cover-small.webp 300w, https://example.test/uploads/first-cover.webp 1200w'}}}}});
  assert.equal(firstCover.value.image,'https://example.test/uploads/first-cover.webp');assert(firstCover.value.imageSrcset.includes('300w'));
  for(const options of [{ok:false},{response:{...record,source:'en-other'}},{response:{...record,lang:'zh'}},{response:{...record,product:{...record.product,id:'other'}}},{error:new Error('Network failed')}]) assert.equal((await load(options)).value.rows,null,'Failed or mismatched content must never fall back to index details');
  await assert.rejects(load({error:Object.assign(new Error('Cancelled'),{name:'AbortError'})}));
  const results={innerHTML:''};
  const c={Map,text:(zh,en)=>en,escape,results};
  vm.runInNewContext(extract('  const renderTable =','  const refresh =')+'\nglobalThis.render=renderTable;',c);
  c.render([{id:'en-a',title:'A <script>',image:'',rows:new Map([['ingredients',{label:'Ingredients',value:'Sugar & water',notes:['Pending <confirmation>']}],['storage',{label:'Storage',value:'Cool',notes:[]}]])},{id:'en-b',title:'B',image:'',rows:new Map([['ingredients',{label:'Ingredients',value:'Cocoa',notes:[]}]])}]);
  assert(results.innerHTML.includes('Not Provided'));assert(results.innerHTML.includes('<small>Pending &lt;confirmation&gt;</small>'));assert(results.innerHTML.includes('A &lt;script&gt;'));assert(!results.innerHTML.includes('<script>'));assert.equal((results.innerHTML.match(/scope="col"/g)||[]).length,3);assert.equal((results.innerHTML.match(/scope="row"/g)||[]).length,2);
  const field = label => [label, {label, value: 'Example', notes: []}];
  c.render([{id:'en-a', title:'A', rows:new Map([field('Only A'), field('Common')])},
    {id:'en-b', title:'B', rows:new Map([field('Common'), field('Only B')])}]);
  assert(results.innerHTML.indexOf('Common') < results.innerHTML.indexOf('Only A'));
  assert(results.innerHTML.includes('Only B'));
  const mockRow = (label, textContent) => ({querySelectorAll: () => [
    {textContent:label}, {cloneNode: () => ({textContent, querySelectorAll: () => []})}
  ]});
  const template = {content: {querySelectorAll: () => [mockRow('Size / Unit', 'First'), mockRow('size／unit', 'Second')]}};
  const parser = {document: {createElement: () => template}};
  vm.runInNewContext(extract('  const normalize =','  const safeImage =')+'\nglobalThis.parse=overviewRows;', parser);
  const fields = parser.parse('<table></table>');
  assert.equal(fields.size, 1);
  assert.equal(fields.get('size/unit').value, 'First · Second');
  c.render([{id:'en-a',title:'Unavailable',image:'',rows:null}]);assert(results.innerHTML.includes('data-compare-retry'));assert(!results.innerHTML.includes('Current Native Flavour'));
  const selection={selected:['en-a','en-b','en-c'],products:{'en-a':{},'en-b':{},'en-c':{},'en-d':{}},status:{},text:(zh,en)=>en,sync(){},dialog:{open:false}};
  vm.createContext(selection);vm.runInContext(extract('  const change =','  document.addEventListener(\'click\'')+'\nglobalThis.change=change;',selection);
  selection.change('en-d');assert.equal(selection.selected.length,3);assert(selection.status.textContent.includes('Remove One First'));
  selection.change('en-a');selection.change('en-d');assert.deepEqual([...selection.selected],['en-b','en-c','en-d']);selection.change('__proto__');assert.equal(selection.selected.length,3);
  for(const file of ['theme/assets/js/products.js','theme/product-detail.php'])assert(fs.readFileSync(file,'utf8').includes('data-product-compare='));
  // The narrow layout hides long labels visually. Its live region still
  // announces the complete selection and the same actions work in both locales.
  for (const lang of ['zh','en']) {
    const total = {}, tray = {
      setAttribute() {},
      querySelector(selector) {
        if (selector === '[data-compare-total]') return total;
        assert.equal(selector, '[data-compare-clear]');
        return {addEventListener: (type, clear) => { tray.clear = clear; }};
      }
    };
    const fixture = {
      text: (zh, en) => lang === 'zh' ? zh : en,
      document: {createElement: () => tray, querySelectorAll: () => []},
      status: {}, dialog: {open:false}, picker: {}, products:null,
      selected: ['a'], storageKey: 'fixture', localStorage: {setItem() {}}
    };
    vm.runInNewContext(extract('  const tray =', '  const dialog =') +
      extract('  const sync =', '  const loadIndex =') +
      extract("  tray.querySelector('[data-compare-clear]').addEventListener", "  picker.addEventListener('change'") +
      'sync();this.sync=sync;', fixture);
    assert(!tray.hidden && tray.innerHTML.includes('data-compare-open') && tray.innerHTML.includes('data-compare-clear'));
    assert.equal(total.textContent, '1 / 3');
    fixture.selected.push('b','c');
    fixture.sync();
    const label = tray.innerHTML.split('<button')[0].replace('data-compare-total></span>', '>'+total.textContent+'</span>').replace(/<[^>]+>/g, '');
    assert.equal(label, lang === 'zh' ? '已选 3 / 3 款产品' : '3 / 3 Products Selected');
    tray.clear();
    assert(tray.hidden && total.textContent === '0 / 3');
  }
  assert(source.includes("if (event.key === 'Escape') event.stopPropagation()"));
  const gestures={}, classes=new Set(), captured=new Set();
  const scroller={scrollLeft:80,classList:{add:name=>classes.add(name),remove:name=>classes.delete(name)},addEventListener:(name,fn)=>{gestures[name]=fn;},setPointerCapture:id=>captured.add(id),hasPointerCapture:id=>captured.has(id),releasePointerCapture:id=>captured.delete(id)};
  const gestureContext={Math};vm.createContext(gestureContext);
  vm.runInContext(extract('  const enableCompareDrag =',"  enableCompareDrag(dialog.querySelector")+'\nglobalThis.enable=enableCompareDrag;',gestureContext);gestureContext.enable(scroller);
  const point=(x,y,extra={})=>({pointerType:'mouse',isPrimary:true,button:0,pointerId:7,clientX:x,clientY:y,target:{closest:()=>null},preventDefault(){this.prevented=true;},...extra});
  gestures.pointerdown(point(240,80));const horizontal=point(170,82);gestures.pointermove(horizontal);
  assert.equal(scroller.scrollLeft,150);assert(horizontal.prevented&&captured.has(7)&&classes.has('is-dragging'));
  gestures.pointerup(point(170,82));assert(!captured.size&&!classes.size);
  gestures.pointerdown(point(240,80));const vertical=point(242,130);gestures.pointermove(vertical);gestures.pointermove(point(120,130));
  assert.equal(scroller.scrollLeft,150);assert(!vertical.prevented&&!captured.size,'Vertical gestures remain native and never become a sideways drag');
  gestures.pointerdown(point(240,80,{target:{closest:()=>({})}}));gestures.pointermove(point(100,80));assert.equal(scroller.scrollLeft,150,'Removal controls must not start a drag');
  gestures.pointerdown(point(240,80));gestures.pointerleave(point(239,80));gestures.pointermove(point(100,80));assert.equal(scroller.scrollLeft,150);
  gestures.pointerdown(point(240,80));gestures.pointermove(point(200,80));gestures.pointercancel(point(200,80));assert(!captured.size&&!classes.size);
  const beforeNativeSwipe=scroller.scrollLeft;
  for(const pointerType of ['touch','pen']) {
    gestures.pointerdown(point(240,80,{pointerType}));const nativeSwipe=point(120,80,{pointerType});gestures.pointermove(nativeSwipe);gestures.pointerup(nativeSwipe);
    assert(!nativeSwipe.prevented&&!captured.size&&!classes.size,'Touch and pen swipes remain entirely native');
    assert.equal(scroller.scrollLeft,beforeNativeSwipe,'JavaScript must not drive touch momentum');
  }
  function sharedSelection(lang,hash='',stored='["en-old"]',common=null) {
    const context={lang,URL,URLSearchParams,Set,Array,JSON,storageKey:'selection',location:{hash,href:'https://example.test/en/product/current/?category=test#product-en-current'},localStorage:{getItem:()=>common},sessionStorage:{getItem:()=>stored}};
    vm.runInNewContext(extract('  const cleanIds =','  let products')+'\nglobalThis.selection={get:()=>selected,set:ids=>selected=cleanIds(ids),url:comparisonUrl,read:sharedIds};',context);return context.selection;
  }
  const shared=sharedSelection('en','#compare=en-a,en-b,en-a,en-c,en-d,zh-other,../unsafe');assert.deepEqual([...shared.get()],['en-a','en-b','en-c']);
  const sharedUrl=new URL(shared.url());assert.equal(sharedUrl.pathname,'/en/product/');assert.equal(sharedUrl.search,'');assert.equal(sharedUrl.hash,'#compare=en-a,en-b,en-c');
  shared.set(['en-c','en-b']);assert.equal(new URL(shared.url()).hash,'#compare=en-c,en-b','Sharing follows the current selection and its order');
  assert.deepEqual([...sharedSelection('en','#compare=<script>,zh-a,../invalid').get()],['en-a']);
  assert.deepEqual([...sharedSelection('en').get()],['en-old']);
  assert.deepEqual([...sharedSelection('zh','','[]','["a","b","a"]' ).get()],['zh-a','zh-b']);
  assert.deepEqual([...sharedSelection('en','','["en-old"]','[]').get()],[], 'A shared clear must not revive the old per-language selection');
  assert.deepEqual([...sharedSelection('zh','','["en-old"]','invalid').get()],['zh-old'], 'Legacy IDs migrate to the current language');
  assert.deepEqual([...sharedSelection('en','','[]','[null,42,"../bad","<script>","zh-a"]' ).get()],['en-a']);
  const selectionEvents={}, savedSync=[], syncContext={storageKey:'selection',storedIds:()=>['zh-a','zh-gone'],products:{'zh-a':{}},selected:[],Object,window:{addEventListener:(type,fn)=>{selectionEvents[type]=fn;}},document:{addEventListener(){}},sync:persist=>savedSync.push(persist),dialog:{open:true},refresh(){syncContext.refreshed=(syncContext.refreshed||0)+1;}};
  vm.createContext(syncContext);
  vm.runInContext(source.slice(source.indexOf('  const restoreSelection ='),source.indexOf('  sync();',source.indexOf('  const restoreSelection ='))),syncContext);
  selectionEvents.storage({key:'other'});assert.equal(savedSync.length,0);
  selectionEvents.storage({key:'selection'});assert.deepEqual([...syncContext.selected],['zh-a']);assert.deepEqual(savedSync,[false]);assert.equal(syncContext.refreshed,1);
  selectionEvents.pageshow({persisted:true});assert.equal(syncContext.refreshed,2);
  const zhShare=sharedSelection('zh','#compare=zh-a,zh-b');assert.equal(new URL(zhShare.url()).pathname,'/product/');
  const shareSource=fs.readFileSync('theme/assets/js/reader-share.js','utf8');const helpers=shareSource.slice(shareSource.indexOf('  const shareUrl ='),shareSource.indexOf('  const showShareQr ='));
  const assetContext={URL,document:{currentScript:{src:'https://example.test/theme/assets/js/reader-share.js?ver=123'}}};
  vm.runInNewContext(shareSource.slice(0,shareSource.indexOf('window.luxInitReaderShare'))+'\nglobalThis.asset=luxShareAsset;',assetContext);
  assert.equal(assetContext.asset('css/reader-share.css'),'https://example.test/theme/assets/css/reader-share.css?ver=123','Reader styles retain the script cache version');
  assert.equal(assetContext.asset('js/vendor/qrcode.js'),'https://example.test/theme/assets/js/vendor/qrcode.js?ver=123');
  let currentUrl='https://example.test/en/product/#compare=en-a,en-b';
  const shareContext={options:{getUrl:()=>currentUrl,getTitle:()=> 'Selected Products'},body:{querySelector:()=>null},location:{href:'https://example.test/current/'},document:{title:'Page Title'}};
  vm.runInNewContext(helpers+'\nglobalThis.share={url:shareUrl,title:shareTitle};',shareContext);assert.equal(shareContext.share.url(),currentUrl);currentUrl='https://example.test/en/product/#compare=en-b,en-c';assert.equal(shareContext.share.url(),currentUrl);assert.equal(shareContext.share.title(),'Selected Products');
  shareContext.options={};assert.equal(shareContext.share.url(),'https://example.test/current/');assert.equal(shareContext.share.title(),'Page Title','Existing three-argument readers retain their normal sharing');
  console.log('PASS current product identities, no stale fallback, cancellation, safe row/notes rendering, missing fields, union alignment, three-product limit, removal and comparison entry points.');
})().catch(error=>{console.error(error);process.exitCode=1;});
