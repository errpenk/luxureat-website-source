const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('theme/assets/js/product-compare.js', 'utf8');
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
  const fresh=await load();assert.equal(fresh.value.title,'Current Native Title');assert.equal(fresh.value.image,'https://example.test/uploads/thumb.webp');assert.equal(fresh.calls[0].url,'/api/product/en/en-sample');assert.equal(fresh.calls[0].options.cache,'no-store');assert.equal(fresh.calls[0].options.signal,'signal');
  for(const options of [{ok:false},{response:{...record,source:'en-other'}},{response:{...record,lang:'zh'}},{response:{...record,product:{...record.product,id:'other'}}},{error:new Error('Network failed')}]) assert.equal((await load(options)).value.rows,null,'Failed or mismatched content must never fall back to index details');
  await assert.rejects(load({error:Object.assign(new Error('Cancelled'),{name:'AbortError'})}));
  const results={innerHTML:''};
  const c={Map,text:(zh,en)=>en,escape,results};
  vm.runInNewContext(extract('  const renderTable =','  const refresh =')+'\nglobalThis.render=renderTable;',c);
  c.render([{id:'en-a',title:'A <script>',image:'',rows:new Map([['ingredients',{label:'Ingredients',value:'Sugar & water',notes:['Pending <confirmation>']}],['storage',{label:'Storage',value:'Cool',notes:[]}]])},{id:'en-b',title:'B',image:'',rows:new Map([['ingredients',{label:'Ingredients',value:'Cocoa',notes:[]}]])}]);
  assert(results.innerHTML.includes('Not Provided'));assert(results.innerHTML.includes('<small>Pending &lt;confirmation&gt;</small>'));assert(results.innerHTML.includes('A &lt;script&gt;'));assert(!results.innerHTML.includes('<script>'));assert.equal((results.innerHTML.match(/scope="col"/g)||[]).length,3);assert.equal((results.innerHTML.match(/scope="row"/g)||[]).length,2);
  c.render([{id:'en-a',title:'Unavailable',image:'',rows:null}]);assert(results.innerHTML.includes('data-compare-retry'));assert(!results.innerHTML.includes('Current Native Flavour'));
  const selection={selected:['en-a','en-b','en-c'],products:{'en-a':{},'en-b':{},'en-c':{},'en-d':{}},status:{},text:(zh,en)=>en,sync(){},dialog:{open:false}};
  vm.createContext(selection);vm.runInContext(extract('  const change =','  document.addEventListener(\'click\'')+'\nglobalThis.change=change;',selection);
  selection.change('en-d');assert.equal(selection.selected.length,3);assert(selection.status.textContent.includes('Remove One First'));
  selection.change('en-a');selection.change('en-d');assert.deepEqual([...selection.selected],['en-b','en-c','en-d']);selection.change('__proto__');assert.equal(selection.selected.length,3);
  for(const file of ['theme/assets/js/products.js','theme/product-detail.php'])assert(fs.readFileSync(file,'utf8').includes('data-product-compare='));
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
  console.log('PASS current product identities, no stale fallback, cancellation, safe row/notes rendering, missing fields, union alignment, three-product limit, removal and comparison entry points.');
})().catch(error=>{console.error(error);process.exitCode=1;});
