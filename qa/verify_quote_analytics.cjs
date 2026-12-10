const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const core = fs.readFileSync('theme/assets/js/core.js', 'utf8');
const analytics = core.slice(core.indexOf('const luxDelayedAnalytics ='), core.indexOf('if (luxDelayedAnalytics) {'));
function browser(consent = 'analytics', inline = '') {
  const listeners = {}, appended = [], queue = [];
  const loader = {src: 'https://www.googletagmanager.com/gtag/js?id=G-TEST123', attributes: [{name:'src', value:'https://www.googletagmanager.com/gtag/js?id=G-TEST123'}], textContent:''};
  const scripts = [loader, ...(inline ? [{attributes:[], textContent:inline}] : [])];
  const template = {content:{querySelectorAll:()=>scripts,querySelector:()=>loader}};
  const c = {URL, URLSearchParams, Date, Set, JSON, Number, encodeURIComponent, decodeURIComponent, location:{origin:'https://example.test',pathname:'/product/',protocol:'https:',hash:'#inquiry&sku=TEST-001&format=125%20g&product=Private%20customer%20notes'}, localStorage:{getItem:()=>consent,setItem(){}}, window:{}, document:{cookie:'',documentElement:{lang:'en',dataset:{}},querySelector:()=>template,addEventListener:(name, fn)=>(listeners[name] ||= []).push(fn),createElement:()=>({setAttribute(name,value){this[name]=value;}}),head:{appendChild(script){appended.push(script);if(!script.src && script.textContent)vm.runInContext(script.textContent,c);}}}};
  vm.createContext(c); vm.runInContext(analytics,c);
  return {c,appended,listeners,events:()=>Array.from(c.window.dataLayer||[]).filter(x=>x[0]==='event').map(x=>[x[1],JSON.parse(JSON.stringify(x[2]))])};
}
for(const consent of [null,'necessary']) {
  const b=browser(consent);b.c.window.luxTrack('quote_click');assert.equal(b.appended.length,0);assert.equal(b.events().length,0);
}
const b=browser();
b.c.window.luxTrack('quote_click',{product_sku:'TEST-001'});
assert.equal(b.appended.length,1);
assert.deepEqual(Array.from(b.c.window.dataLayer).map(x=>x[0]),['js','config','event']);
assert.equal(b.c.window.dataLayer[1][1],'G-TEST123');
assert.equal(b.c.window.dataLayer[1][2].page_location,'https://example.test/product/');
b.c.window.luxTrack('quote_submit');assert.equal(b.appended.length,1);
const context=JSON.parse(JSON.stringify(b.c.window.luxQuoteContext()));
assert.deepEqual(context,{product_sku:'TEST-001',product_format:'125 g'});
assert.equal(b.c.window.luxQuoteContext('#sku=mail%40example.test').product_sku,'');
assert.equal(b.c.window.luxQuoteContext('#format='+ 'x'.repeat(200)).product_format.length,80);
const link={href:'https://example.test/cooperation/#inquiry&sku=TEST-001&format=50g&product=Private%20customer%20notes',dataset:{quoteLocation:'related_products'}};
for(const listener of b.listeners.click)listener({target:{closest:(selector)=>selector==='[data-quote-location]'?link:null}});
assert.deepEqual(b.events().at(-1),['quote_click',{product_sku:'TEST-001',product_format:'50g',cta_location:'related_products',page_language:'en'}]);
assert(!JSON.stringify(b.events()).includes('Private customer'));
const preserved=browser('analytics','window.dataLayer = []; window.gtag = function(){ window.dataLayer.push(arguments); }; window.gtag("config", "G-NATIVE", {native_setting:true});');
preserved.c.window.luxTrack('quote_click');
assert.equal(preserved.appended.length,2);assert.equal(preserved.c.window.dataLayer[0][1],'G-NATIVE');assert.equal(preserved.c.window.dataLayer.length,2);
preserved.c.window.gtag=()=>{throw Error('Blocked tag');};assert.doesNotThrow(()=>preserved.c.window.luxTrack('quote_click'));

const brand = fs.readFileSync('theme/assets/js/brand.js','utf8');
function formHarness({valid=true, kind='quote', mode='success', config=true, pending=false}={}) {
  const events=[],requests=[],state={reset:0};let handler,resolveRequest;
  const fields={};
  for(const name of ['name','company','product_industry','phone','email','inquiry_type','message','estimated_quantity','delivery_market','target_date'])fields[name]={value:'Private '+name,validity:{valid:true},closest:()=>({classList:{remove(){},add(){}}}),focus(){}};
  fields.email.value='private@example.test';if(!valid)fields.name.value='';
  const button={disabled:false,textContent:'Send'};
  const feedback={textContent:'',classList:{toggle(){},remove(){},add(){}}};
  const form={elements:{namedItem:name=>fields[name]},classList:{contains:()=>kind==='quote'},querySelector:selector=>selector==='[data-contact-feedback]'?feedback:selector==='[type="submit"]'?button:null,querySelectorAll:()=>[],addEventListener:(name,fn)=>{if(name==='submit')handler=fn;},reset(){state.reset++;fields.product_industry.value='';}};
  const result=()=>mode==='network'?Promise.reject(Error('private server detail')):Promise.resolve({ok:mode!=='http',json:()=>mode==='json'?Promise.reject(Error('bad json')):Promise.resolve({success:mode!=='rejected',data:{message:'Result'}})});
  const c={URLSearchParams,location:{hash:'#inquiry&sku=TEST-001&format=125g',search:''},window:{luxQuoteContext:()=>({product_sku:'TEST-001',product_format:'125g'}),luxTrack:(...args)=>events.push(args),...(config?{LuxureatContact:{ajaxUrl:'https://example.test/ajax',nonce:'test'}}:{})},document:{documentElement:{lang:'en'},querySelector:selector=>selector==='[data-contact-form]'?form:{href:'mailto:team@example.test',closest:()=>({href:'mailto:team@example.test'})}},FormData:class{constructor(){this.values=new Map(Object.entries(fields).map(([k,v])=>[k,v.value]));}get(k){return this.values.get(k);}set(k,v){this.values.set(k,v);}},fetch:(...args)=>{requests.push(args);return pending?new Promise(resolve=>{resolveRequest=()=>result().then(resolve);}):result();}};
  c.window.location=c.location;
  vm.runInNewContext(brand,c);
  return {events,requests,state,button,submit:()=>handler({preventDefault(){}}),resolve:()=>resolveRequest()};
}
(async()=>{
  const ok=formHarness();await ok.submit();assert.deepEqual(ok.events.map(x=>x[0]),['quote_submit','generate_lead']);assert.equal(ok.state.reset,1);assert.equal(ok.button.disabled,false);
  assert.equal(ok.events[1][1].product_sku,'TEST-001');assert(!JSON.stringify(ok.events).includes('Private'));assert(!JSON.stringify(ok.events).includes('private@example.test'));
  for(const mode of ['http','rejected','network','json']){const f=formHarness({mode});await f.submit();assert.deepEqual(f.events.map(x=>x[0]),['quote_submit','quote_submit_failure']);assert.equal(f.state.reset,0);assert.equal(f.button.disabled,false);assert.equal(f.events[1][1].failure_reason,'request_failed');}
  const invalid=formHarness({valid:false});await invalid.submit();assert.equal(invalid.requests.length,0);assert.deepEqual(invalid.events.map(x=>x[0]),['quote_submit_failure']);
  const fallback=formHarness({config:false});await fallback.submit();assert.equal(fallback.requests.length,0);assert.equal(fallback.events[0][1].failure_reason,'email_fallback');
  const contact=formHarness({kind:'contact'});await contact.submit();assert.equal(contact.events.length,0);
  const double=formHarness({pending:true});const first=double.submit();await double.submit();assert.equal(double.requests.length,1);double.resolve();await first;assert.equal(double.events.filter(x=>x[0]==='generate_lead').length,1);
  console.log('PASS quote analytics: consent, preserved native initialization, queue fallback, each CTA source, SKU/format, no customer fields, success-only leads, validation/network/server/JSON failures, mail fallback and duplicate-submit guard.');
})().catch(error=>{console.error(error);process.exitCode=1;});
