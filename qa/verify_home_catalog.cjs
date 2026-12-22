const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('theme/assets/js/core.js', 'utf8');
const block = source.slice(source.indexOf('const luxDeferredScripts ='), source.indexOf('\ndocument.querySelectorAll("#selected-products'));
async function setup({badCatalog = false, failScript = false} = {}) {
  const calls = [], scripts = [];
  let failed = false;
  const c = {URL, Map, luxIsMobile:true, luxSaveData:false, window:{luxReaderLoadError:()=>{c.errorCount=(c.errorCount||0)+1;},LUXUREAT_SHARED:{catalogEndpoint:'/wp-json/luxureat/v1/catalog/en/'}}, location:{}, document:{currentScript:{src:'https://example.test/theme/assets/js/core.js?v=1'},querySelector:()=>({}),createElement:()=>({}),addEventListener(type,fn){if(type==='click')c.clickHandler=fn;},body:{append(script){scripts.push(script.src);queueMicrotask(()=>{if(failScript&&!failed&&script.src.includes('products.js')){failed=true;script.onerror(new Error('Network failed'));}else script.onload();});}}}, fetch:async(url, options)=>{calls.push({url,options});const kind=url.split('/').at(-1);return {ok:true,json:async()=>badCatalog&&kind==='products'?{products:null}:kind==='products'?{products:{'en-one':{title:'Current native product'}}}:kind==='journal'?{articles:{'en-story':{title:'Current native story'}}}:{events:[]}};}};
  vm.createContext(c); vm.runInContext(block.slice(0,block.lastIndexOf('}'))+'globalThis.loadReaders=loadDeferredScripts;\n}',c);
  return {c,calls,scripts};
}
(async()=>{
  const {c,calls,scripts}=await setup();
  assert.equal(calls.length, 0, 'Initial exhibition must not wait for a separate event catalog');
  assert.equal(await c.loadReaders(),true);
  assert(!scripts.some(url => url.endsWith('/events.js?v=1')), 'Reader loading must not rebuild the server-rendered carousel');
  assert.deepEqual(calls.map(x=>x.url).sort(),['events','journal','products'].map(kind=>'/wp-json/luxureat/v1/catalog/en/'+kind).sort());
  assert(calls.every(x=>x.options.cache==='no-store')); assert.equal(c.window.LUXUREAT_PRODUCT_DATA.products['en-one'].title,'Current native product');
  assert(scripts.every(url=>url.includes('/assets/js/')&&!url.includes('/data/'))); assert(scripts.some(url=>url.includes('event-utils.js')));
  assert(scripts.findIndex(url=>url.includes('product-compare.js')) > scripts.findIndex(url=>url.includes('products.js')),'Comparison loads after product and share runtimes on home readers');
  const count=scripts.length; await c.loadReaders(); assert.equal(scripts.length,count,'Successful runtime scripts load once');
  const invalid=await setup({badCatalog:true}); assert.equal(await invalid.c.loadReaders(),false); assert(!invalid.c.window.LUXUREAT_PRODUCT_DATA);
  const retry=await setup({failScript:true}); assert.equal(await retry.c.loadReaders(),false); assert.equal(await retry.c.loadReaders(),true);
  assert.equal(retry.scripts.filter(url=>url.includes('journal.js')).length,1,'Retry must not redeclare a previously loaded runtime');
  const failedEntry=await setup({badCatalog:true}); let clicked=0;
  const trigger={href:'/en/blog/current/',click(){clicked++;}};
  const click={target:{closest:()=>trigger},preventDefault(){},stopImmediatePropagation(){}};
  failedEntry.c.clickHandler(click); await new Promise(setImmediate);
  assert.equal(failedEntry.c.errorCount,1); assert.equal(failedEntry.c.location.href,undefined); assert.equal(clicked,0);
  const goodEntry=await setup(); goodEntry.c.clickHandler(click); await new Promise(setImmediate);
  assert.equal(clicked,1,'A successful lazy reader download replays the original dialog trigger');
  console.log('PASS home native catalogs: current body-free metadata, no-store, lazy runtime code, invalid payload isolation and retry without duplicate scripts or old data files.');
})().catch(error=>{console.error(error);process.exitCode=1;});
