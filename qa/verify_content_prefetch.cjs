const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('theme/assets/js/core.js','utf8');
const code = source.slice(source.indexOf('const luxNearbyImagePending ='),source.indexOf('const luxContentTriggerSelector ='));
let now = 0, requests = 0, fail = false, response = {ok:true};
const c = {window:{}, Map, luxSaveData:false, luxIsMobile:false, Date:{now:()=>now}, setTimeout(){}, fetch:async(url,options)=>{requests++;c.options=options;if(fail)throw Error('offline');return response;}};
vm.createContext(c);vm.runInContext(code+'\nglobalThis.warm=luxPrefetchContent;',c);
(async()=>{
 const productUrl = '/product/zh/zh-sample';
 const readProduct = async (statuses, controller) => {
   const calls = [];
   const product = {window:{},setTimeout:resolve=>resolve(),fetch:async(url, options)=>{
     assert.equal(url,productUrl);assert.equal(options.cache,'no-store');
     calls.push(statuses.shift());return {status:calls.at(-1)};
   }};
   vm.runInNewContext(code,product);
   const read = product.window.luxFetchProduct(productUrl,{cache:'no-store',signal:controller?.signal});
   if(controller) {
     controller.abort();await assert.rejects(read,{name:'AbortError'});
   } else await read;
   return calls;
 };
 assert.deepEqual(await readProduct([500,500,200]),[500,500,200]);
 assert.deepEqual(await readProduct([500,500,500,200]),[500,500,500]);
 assert.deepEqual(await readProduct([500,404,200]),[500,404]);
 assert.deepEqual(await readProduct([403,200]),[403]);
 assert.deepEqual(await readProduct([500,200],new AbortController()),[500]);
 assert.doesNotMatch(source.match(/const luxContentTriggerSelector = .*;/)[0],/data-product-open/);
 c.warm('/public');assert.equal(requests,1);assert.equal(c.options.cache,'no-store');
 assert.equal(await c.window.luxFetchContent('/public',{cache:'no-store'}),response);assert.equal(requests,1,'Click consumes the in-flight prefetch');
 await c.window.luxFetchContent('/public',{cache:'no-store'});assert.equal(requests,2,'Reopening performs a fresh public read');
 c.warm('/expired');now=30001;await c.window.luxFetchContent('/expired');assert.equal(requests,4,'Expired prefetch cannot serve stale body');
 fail=true;c.warm('/failed');await new Promise(resolve=>setImmediate(resolve));fail=false;await c.window.luxFetchContent('/failed');assert.equal(requests,6,'A failed warm-up is retryable');
 // Click while a failed speculative request is still in flight: perform one real read.
 let resolveWarm;let recovery=0;const defaultFetch=c.fetch;
 c.fetch=()=>new Promise(resolve=>{resolveWarm=resolve;});c.warm('/in-flight-failure');
 const clicked=c.window.luxFetchContent('/in-flight-failure',{cache:'no-store'});
 c.fetch=async()=>{recovery++;return response;};resolveWarm(null);
 assert.equal(await clicked,response);assert.equal(recovery,1);
 c.fetch=()=>Promise.resolve({ok:false,status:404});c.warm('/removed');
 const removed=c.window.luxFetchContent('/removed');c.fetch=async()=>{throw Error('Must not retry removed content');};
 assert.equal((await removed).status,404,'Unpublished content never retries or falls back to stale data');c.fetch=defaultFetch;
 c.luxSaveData=true;c.warm('/save-data');assert.equal(requests,6,'Do not warm content on data-saving connections');
 c.luxSaveData=false;c.innerHeight=800;
 let observed=0, onLoad;
 const welcome=new EventTarget(),guide=new EventTarget();
 let mounted=true,auto=false;
 c.document={body:{},readyState:'loading',querySelector(selector){
   if(selector==='body.lux-academy-page > dialog.lux-welcome')return mounted?welcome:null;
   assert.equal(selector,'body.lux-academy-page > #purchase-tab[data-auto-at-top]');
   return auto?{shadowRoot:{querySelector:()=>guide}}:null;
 },querySelectorAll:()=>[{}]};
 c.addEventListener=(type,callback)=>{assert.equal(type,'load');onLoad=callback;};
 c.window.IntersectionObserver=true;
 c.IntersectionObserver=class {constructor(callback){c.intersect=callback;}observe(){observed++;}unobserve(){}};
 c.MutationObserver=class {observe(){}};
 c.luxContentTriggerUrl=target=>target.url;
 c.luxContentTriggerSelector='[data-reader-open]';
 const start=source.indexOf("if (!luxSaveData && 'IntersectionObserver' in window)");
 vm.runInContext(source.slice(start,source.indexOf('const luxCoreUrl =',start)),c);
 assert.equal(observed,0,'Speculative bodies wait for initial images');onLoad();
 assert.equal(observed,0,'Do not warm articles hidden by the welcome dialog');
 mounted=false;auto=true;
 welcome.dispatchEvent(new Event('close'));welcome.dispatchEvent(new Event('close'));
 assert.equal(observed,0,'Defer article lookahead through the automatic guide');
 auto=false;
 guide.dispatchEvent(new Event('close'));guide.dispatchEvent(new Event('close'));
 assert.equal(observed,1);
 c.intersect([{target:{url:'/scrolled-away',isConnected:true,getBoundingClientRect:()=>({top:5000,bottom:5050})},isIntersecting:true}]);
 assert.equal(requests,6,'Skip queued cards that have scrolled away');
 c.intersect([{target:{url:'/nearby',isConnected:true,getBoundingClientRect:()=>({top:100,bottom:150})},isIntersecting:true}]);
 assert.equal(requests,7,'Warm cards still near the visible viewport');
 await new Promise(resolve=>setImmediate(resolve));
 // Mobile warms unopened bodies only after nearby pictures finish, one at a time.
 c.luxIsMobile=true;c.document.images=[];const listeners={};
 c.document.addEventListener=(type,fn)=>{listeners[type]=fn;};
 vm.runInContext('{'+source.slice(start,source.indexOf('const luxCoreUrl =',start))+'}',c);
 onLoad();
 const pending={complete:false,getAttribute:()=>'/current.webp',getBoundingClientRect:()=>({width:200,top:200,bottom:400})};
 c.document.images=[pending];let before=requests;
 c.intersect([{target:{url:'/wait-picture',isConnected:true,getBoundingClientRect:()=>({top:100,bottom:150})},isIntersecting:true}]);
 assert.equal(requests,before,'Visible images get bandwidth before speculative bodies');
 pending.complete=true;listeners.load({target:{tagName:'IMG'}});
 assert.equal(requests,before+1,'Resume warming after the image loads');
 await new Promise(resolve=>setImmediate(resolve));
 pending.complete=false;c.intersect([{target:{url:'/after-error',isConnected:true,getBoundingClientRect:()=>({top:100,bottom:150})},isIntersecting:true}]);
 assert.equal(requests,before+1);pending.complete=true;listeners.error({target:{tagName:'IMG'}});assert.equal(requests,before+2,'Image failures do not deadlock prefetch');
 console.log('PASS one-use prefetch, no-store, expiry, fresh reopening, retry, data saver and scrolled-away card isolation.');
})().catch(error=>{console.error(error);process.exitCode=1;});

{
 const scope={window:{LUXUREAT_WP_CONTENT:'/api/',luxLoadAcademyArticle(){}},document:{documentElement:{lang:'zh'}},luxIsMobile:false};
 vm.runInNewContext(source.slice(source.indexOf('const luxContentTriggerUrl ='),source.indexOf("['pointerover', 'focusin', 'touchstart']"))+'globalThis.resolve=luxContentTriggerUrl;',scope);
 assert.equal(scope.resolve({dataset:{readerOpen:'zh-academy-test'}}),'');
 assert.equal(scope.resolve({dataset:{readerRelated:'zh-academy-test'}}),'');
 assert.equal(scope.resolve({dataset:{readerOpen:'zh-recipe-test'}}),'/api/recipe/zh/zh-recipe-test');
 scope.luxIsMobile=true;
 assert.equal(scope.resolve({dataset:{readerOpen:'zh-academy-test'}}),'/api/blog/zh/zh-academy-test');
}
