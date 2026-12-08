const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('theme/assets/js/core.js','utf8');
const code = source.slice(source.indexOf('const luxContentPrefetch ='),source.indexOf('const luxContentTriggerSelector ='));
let now = 0, requests = 0, fail = false, response = {ok:true};
const c = {window:{}, Map, luxSaveData:false, Date:{now:()=>now}, setTimeout(){}, fetch:async(url,options)=>{requests++;c.options=options;if(fail)throw Error('offline');return response;}};
vm.createContext(c);vm.runInContext(code+'\nglobalThis.warm=luxPrefetchContent;',c);
(async()=>{
 c.warm('/public');assert.equal(requests,1);assert.equal(c.options.cache,'no-store');
 assert.equal(await c.window.luxFetchContent('/public',{cache:'no-store'}),response);assert.equal(requests,1,'Click consumes the in-flight prefetch');
 await c.window.luxFetchContent('/public',{cache:'no-store'});assert.equal(requests,2,'Reopening performs a fresh public read');
 c.warm('/expired');now=30001;await c.window.luxFetchContent('/expired');assert.equal(requests,4,'Expired prefetch cannot serve stale body');
 fail=true;c.warm('/failed');await new Promise(resolve=>setImmediate(resolve));fail=false;await c.window.luxFetchContent('/failed');assert.equal(requests,6,'A failed warm-up is retryable');
 c.luxSaveData=true;c.warm('/save-data');assert.equal(requests,6,'Do not warm content on data-saving connections');
 console.log('PASS one-use in-flight prefetch, no-store, expiry, fresh reopening, failures and data-saver isolation.');
})().catch(error=>{console.error(error);process.exitCode=1;});
