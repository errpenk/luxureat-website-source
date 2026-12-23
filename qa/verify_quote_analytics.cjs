const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const core = fs.readFileSync('theme/assets/js/core.js', 'utf8');
const analytics = core.slice(core.indexOf('const luxDelayedAnalytics ='), core.indexOf('if (luxDelayedAnalytics) {'));
function browser(consent = 'analytics', inline = '', {store,path,search,referrer,agent,team,staff}={}) {
  const listeners = {}, appended = [], queue = [];
  const loader = {src: 'https://www.googletagmanager.com/gtag/js?id=G-TEST123', attributes: [{name:'src', value:'https://www.googletagmanager.com/gtag/js?id=G-TEST123'}], textContent:''};
  const scripts = [loader, ...(inline ? [{attributes:[], textContent:inline}] : [])];
  const template = {content:{querySelectorAll:()=>scripts,querySelector:()=>loader}};
  const c = {URL, URLSearchParams, Date, Set, JSON, Number, encodeURIComponent, decodeURIComponent, location:{origin:'https://example.test',pathname:'/product/',protocol:'https:',hash:'#inquiry&sku=TEST-001&format=125%20g&product=Private%20customer%20notes'}, localStorage:{getItem:key=>key==="luxureat_team_exclude_v1"?(team?"1":null):consent,setItem(){}}, window:{}, document:{cookie:'',documentElement:{lang:'en',dataset:{}},querySelector:key=>key.startsWith('meta[')?staff:template,addEventListener:(name, fn)=>(listeners[name] ||= []).push(fn),createElement:()=>({setAttribute(name,value){this[name]=value;}}),head:{appendChild(script){appended.push(script);if(!script.src && script.textContent)vm.runInContext(script.textContent,c);}}}};
  c.sessionStorage=store;
  if(path)c.location.pathname=path;
  c.location.search=search||'';c.document.referrer=referrer||'';c.window.navigator={userAgent:agent||''};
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
for (const value of ['x'.repeat(200), 'Product catalogue', 'Private text', 'private@example.test']) {
  assert.equal(b.c.window.luxQuoteContext('#format='+encodeURIComponent(value)).product_format,'');
}
function click(browser, href, css='', quoteLocation='', isTrusted=true,product='') {
  const link = {href, dataset:{quoteLocation}, hasAttribute:()=>false, closest:s=>product && s==='[data-inquiry-product]'?{dataset:{inquiryProduct:product}}:null, matches:s=>s===css};
  for (const listener of browser.listeners.click) listener({isTrusted, target:{closest:s=>s==='a[href]'?link:null}});
}
click(b,'https://example.test/cooperation/#inquiry&sku=TEST-001&format=50g&product=Private%20customer%20notes','','related_products');
assert.deepEqual(b.events().at(-1),['quote_click',{inquiry_stage:'entry',inquiry_method:'b2b_quote',inquiry_source:'direct_unknown',product_sku:'TEST-001',product_format:'50g',inquiry_form:'b2b_quote',cta_location:'related_products',page_language:'en'}]);
assert(!JSON.stringify(b.events()).includes('Private customer'));
for (const [url,css,label,kind] of [
  ['/en/cooperation/#inquiry','.lux-contact-b2b-cta','contact_page','quote'],
  ['/cooperation/#inquiry&product=demo','.lux-context-link','content','quote'],
  ['/contact/#brand-consultation','.lux-context-link','content','contact'],
  ['/en/contact/','','page','contact']
]) {
  const test = browser(); click(test,url,css);
  assert.equal(test.events().length,1);
  assert.equal(test.events()[0][0],kind+'_click');
  assert.equal(test.events()[0][1].cta_location,label);
  assert.equal(test.events()[0][1].inquiry_form, kind==='quote'?'b2b_quote':'contact');
}
const skip=browser();
for(const href of ['https://other.invalid/cooperation/#inquiry','/cooperation/','/product/','/contact/#other']) click(skip,href);
click(skip,'/contact/','','',false);
assert.equal(skip.events().length,0);
for (const options of [{staff:true},{team:true}]) {
  const internal=browser('analytics','',options);
  vm.runInContext('loadAnalytics()', internal.c);
  click(internal,'/contact/');
  internal.c.window.luxTrack('generate_lead');
  assert.equal(internal.appended.length,0);
  assert.equal(internal.events().length,0);
  assert.deepEqual(Object.keys(internal.c.window.luxInquiryContext()),[]);
}
for (const [prefix, method] of [['tel:','phone'],['mailto:','email']]) {
  for (const consent of ['analytics','necessary']) {
    const test=browser(consent);
    click(test,prefix+'private@example.test?body=private');
    assert.equal(test.events().length,consent==='analytics'?1:0);
    if(consent==='analytics') {
      const [name,data]=test.events()[0];
      assert.equal(name,'contact_'+method+'_click');
      assert.equal(data.inquiry_method,method);
      assert.equal(data.inquiry_stage,'intent');
      assert.ok(!JSON.stringify(data).includes('private'));
    }
  }
}
const preserved=browser('analytics','window.dataLayer = []; window.gtag = function(){ window.dataLayer.push(arguments); }; window.gtag("config", "G-NATIVE", {native_setting:true});');
preserved.c.window.luxTrack('quote_click');
assert.equal(preserved.appended.length,2);assert.equal(preserved.c.window.dataLayer[0][1],'G-NATIVE');assert.equal(preserved.c.window.dataLayer.length,2);
preserved.c.window.gtag=()=>{throw Error('Blocked tag');};assert.doesNotThrow(()=>preserved.c.window.luxTrack('quote_click'));

const brand = fs.readFileSync('theme/assets/js/brand.js','utf8');
function formHarness({valid=true, kind='quote', mode='success', config=true, pending=false, lang='en', tracker, attribution}={}) {
  const events=[],requests=[],state={reset:0};let handler,resolveRequest;
  const fields={}, listeners={};
  for(const name of ['name','company','product_industry','phone','email','inquiry_type','message','estimated_quantity','delivery_market','target_date'])fields[name]={value:'Private '+name,validity:{valid:true},closest:()=>({classList:{remove(){},add(){}}}),focus(){}};
  fields.email.value='private@example.test';if(!valid)fields.name.value='';
  const button={disabled:false,textContent:'Send'};
  const feedback={textContent:'',classList:{toggle(){},remove(){},add(){}}};
  const form={elements:{namedItem:name=>fields[name]},classList:{contains:()=>kind==='quote'},querySelector:selector=>selector==='[data-contact-feedback]'?feedback:selector==='[type="submit"]'?button:null,querySelectorAll:()=>[],addEventListener:(name,fn)=>{listeners[name]=fn;if(name==='submit')handler=fn;},reset(){state.reset++;fields.product_industry.value='';}};
  const result=async()=>{
    if(mode==='network') throw Error('private server detail');
    const status=mode==='http'?500:mode==='rate'?429:200;
    return {ok:status===200,status,json:async()=>{
      if(mode==='json') throw Error('bad json');
      return {success:mode==='malformed'?'false':mode!=='rejected',data:{message:'Result'}};
    }};
  };
  const c={URLSearchParams,location:{hash:'#inquiry&sku=TEST-001&format=125g',search:''},window:{luxQuoteContext:()=>({product_sku:'TEST-001',product_format:'125g'}),luxTrack:tracker||((...args)=>events.push(args)),...(config?{LuxureatContact:{ajaxUrl:'https://example.test/ajax',nonce:'test'}}:{})},document:{documentElement:{lang},querySelector:selector=>selector==='[data-contact-form]'?form:{href:'mailto:team@example.test',closest:()=>({href:'mailto:team@example.test'})}},FormData:class{constructor(){this.values=new Map(Object.entries(fields).map(([k,v])=>[k,v.value]));}get(k){return this.values.get(k);}set(k,v){this.values.set(k,v);}},fetch:(...args)=>{requests.push(args);return pending?new Promise(resolve=>{resolveRequest=()=>result().then(resolve);}):result();}};
  c.window.location=c.location;c.window.luxInquiryContext=attribution;
  vm.runInNewContext(brand,c);
  return {events,requests,state,button,fields,input:(name,trusted=true)=>listeners.input({target:{name},isTrusted:trusted}),submit:()=>handler({preventDefault(){}}),resolve:()=>resolveRequest()};
}
(async()=>{
  const context = page => JSON.parse(JSON.stringify(page.c.window.luxInquiryContext()));
  for (const [referrer,search,agent,expected] of [
    ['https://www.baidu.com/s?wd=secret','','','baidu'],
    ['https://www.google.com.hk/search','','','google'],
    ['https://www.google.it/','','','google'],
    ['https://mp.weixin.qq.com/','','','wechat'],
    ['https://www.google.com/','?utm_source=WeChat&foo=private','','wechat'],
    ['','?utm_source=baidu','','baidu'],
    ['','?utm_source=google','','google'],
    ['','?utm_source=anonymous%40example.invalid','','other_campaign'],
    ['https://notgoogle.com/','','','other_referral'],
    ['https://google.com.other.invalid/','','','other_referral'],
    ['','','MicroMessenger/fixture','wechat_browser'],
    ['','','','direct_unknown']
  ]) {
    const page=browser('analytics','',{referrer,search,agent});
    assert.deepEqual(context(page),{inquiry_source:expected});
    assert.equal(page.events().length,0);
  }
  for(const kind of ['contact','quote'])for(const dialog of [true,false]){
    let value;
    const store={getItem:()=>value,setItem:(key,v)=>value=v,removeItem:()=>value=null};
    browser('analytics','',{store,search:'?utm_source=wechat&email=private'});
    const listing=browser('analytics','',{store,path:dialog?'/en/product/':'/product/test-item/',referrer:'https://example.test/'});
    const route=kind==='quote'?'/en/cooperation/':'/contact/';
    click(listing,route+(kind==='quote'?'#inquiry&sku=TEST-001&product=Private':'#brand-consultation'),'.lux-context-link','',true,dialog?'test-item':'');
    assert.equal(listing.events().at(-1)[1].inquiry_product,'test-item');
    assert(!/Private|example\.test|utm_source|email/i.test(value));
    const page=browser('analytics','',{store,path:route,referrer:'https://example.test/product/'});
    assert.deepEqual(context(page),{inquiry_source:'wechat',inquiry_product:'test-item',cta_location:'content'});
    const f=formHarness({kind,attribution:page.c.window.luxInquiryContext,tracker:page.c.window.luxTrack});
    f.input('name');await f.submit();
    for(const [,params] of page.events()){
      assert.equal(params.inquiry_product,'test-item');assert.equal(params.inquiry_source,'wechat');
    }
    const body=f.requests[0][1].body;
    assert.equal(body.get('inquiry_source'),'wechat');assert.equal(body.get('inquiry_product'),'test-item');
    assert.equal(body.get('product_sku'),kind==='quote'?'TEST-001':undefined);
    assert.equal(body.get('cta_location'),'content');
    const changed=formHarness({kind,attribution:page.c.window.luxInquiryContext});
    changed.fields.product_industry.value='Private new product';
    await changed.submit();
    assert.equal(changed.events.at(-1)[1].inquiry_product,'test-item');
    assert.equal(changed.requests[0][1].body.get('product_sku'),undefined);
    assert.equal(context(browser('analytics','',{store,path:route})).inquiry_product,undefined);
    const expired=JSON.parse(value);expired.time-=1900000;value=JSON.stringify(expired);
    assert.equal(context(browser('analytics','',{store})).inquiry_source,'direct_unknown');
    click(listing,route+'#inquiry');
    const no=browser('necessary','',{store,path:route});
    assert.equal(value,null);assert.deepEqual(context(no),{});
    const refused=formHarness({kind,attribution:no.c.window.luxInquiryContext,tracker:no.c.window.luxTrack});
    await refused.submit();
    for(const key of ['inquiry_source','inquiry_product','product_sku','product_format','cta_location'])assert.equal(refused.requests[0][1].body.get(key),undefined);
    assert.equal(no.events().length,0);
  }
  const fallback=browser('analytics','',{referrer:'https://example.test/en/product/test-item/',path:'/en/contact/'});
  assert.equal(context(fallback).inquiry_product,'test-item');
  for (const kind of ['quote','contact']) for (const lang of ['en','zh-CN']) {
    const opts={kind,lang};
    const formId=kind==='quote'?'b2b_quote':'contact';
    const ok=formHarness(opts);
    ok.input('website');ok.input('name',false);assert.equal(ok.events.length,0);
    ok.input('name');ok.input('email');await ok.submit();
    assert.deepEqual(ok.events.map(x=>x[0]),[kind+'_start',kind+'_submit','generate_lead']);
    assert.equal(ok.state.reset,1);assert.equal(ok.button.disabled,false);
    for(const [,params] of ok.events){
      assert.equal(params.inquiry_form,formId);assert.equal(params.form_id,formId);
      assert.equal(params.page_language,lang.slice(0,2));
    }
    assert.equal(ok.events[2][1].product_sku,kind==='quote'?'TEST-001':undefined);
    assert(!/Private|example\.test|nonce|message|email|phone|LX-/i.test(JSON.stringify(ok.events)));
    ok.input('name');assert.equal(ok.events.at(-1)[0],kind+'_start');
    const edited=formHarness(opts);edited.fields.product_industry.value='Other';await edited.submit();
    assert.equal(edited.events[1][1].product_sku,undefined);
    const reasons={http:'http_error',rate:'rate_limited',rejected:'rejected',network:'network',json:'invalid_response',malformed:'invalid_response'};
    for(const [mode,reason] of Object.entries(reasons)){
      const f=formHarness({...opts,mode});await f.submit();
      assert.deepEqual(f.events.map(x=>x[0]),[kind+'_submit',kind+'_submit_failure']);
      assert.equal(f.state.reset,0);assert.equal(f.button.disabled,false);
      assert.equal(f.events[1][1].failure_reason,reason);
      assert(!JSON.stringify(f.events).includes('private server detail'));
    }
    for(const [extra,reason] of [[{valid:false},'validation'],[{config:false},'email_fallback']]){
      const f=formHarness({...opts,...extra});await f.submit();
      assert.equal(f.requests.length,0);assert.deepEqual(f.events.map(x=>x[0]),[kind+'_submit_failure']);
      assert.equal(f.events[0][1].failure_reason,reason);
    }
    const double=formHarness({...opts,pending:true});const first=double.submit();await double.submit();
    assert.equal(double.requests.length,1);double.resolve();await first;
    assert.equal(double.events.filter(x=>x[0]==='generate_lead').length,1);
    for(const consent of [null,'necessary','analytics']){
      const analytics=browser(consent);
      const f=formHarness({...opts,tracker:analytics.c.window.luxTrack});
      f.input('name');await f.submit();
      assert.equal(f.state.reset,1);
      assert.deepEqual(analytics.events().map(x=>x[0]),consent==='analytics'?[kind+'_start',kind+'_submit','generate_lead']:[]);
      if(consent!=='analytics')assert.equal(analytics.appended.length,0);
      else {
        assert.deepEqual(analytics.events().map(([,p])=>p.inquiry_stage),['start','submit','success']);
        assert.ok(analytics.events().every(([,p])=>p.inquiry_method===formId));
      }
    }
    const blocked=formHarness({...opts,tracker(){throw Error('blocked');},attribution(){throw Error('storage blocked');}});await blocked.submit();
    assert.equal(blocked.state.reset,1);
  }
  console.log('PASS inquiry analytics: contact and quote, zh/en, entry points, consent, classified failures, strict success, duplicate guard, no customer fields or live requests.');
})().catch(error=>{console.error(error);process.exitCode=1;});

// Simulate the published contact controls with an in-memory clipboard and GA queue.
async function checkWechat(consent, deny = false) {
  const page = browser(consent, '', {path:'/en/product/example/',search:'?utm_source=wechat&email=private'});
  const c = page.c;
  const actions = [];
  const id = {textContent:'  FixtureAccount  ', before:row=>actions.push(row)};
  const block = {querySelector:s=>s.includes('.lux-wechat-copy b')?id:null, closest:()=>null};
  c.document.querySelector=()=>null;
  c.document.querySelectorAll=s=>s==='.lux-product-wechat'?[block]:[];
  c.document.createElement=()=>({setAttribute(key,value){this[key]=value;},append(...nodes){this.nodes=nodes;},addEventListener(key,fn){this[key]=fn;}});
  c.clearTimeout=()=>{};
  c.setTimeout=(fn,ms)=>{assert.equal(ms,2000);c.clearStatus=fn;};
  c.window.addEventListener=()=>{};
  let copied;
  c.navigator={clipboard:{writeText:async text=>{if(deny)throw Error('disabled');copied=text;}}};
  vm.runInContext(core.slice(core.indexOf('const luxCopyIcon ='),core.indexOf('const luxEngagementUrl =')),c);
  const [account,copy,status]=actions[0].nodes;
  assert.equal(account,id);
  assert.equal(copy['aria-label'],'Copy WeChat ID');
  assert.match(copy.innerHTML,/<svg .*<rect /);
  assert.equal(copy.textContent,'');
  assert.equal(copy.type,'button');
  assert.equal(copied,undefined);
  await copy.click();
  assert.equal(copy.disabled,false);
  if(deny){
    assert.match(status.textContent,/press and hold/);
    assert.equal(copied,undefined);
  } else {
    assert.equal(copied,'FixtureAccount');
    assert.equal(status.textContent,'Copied');
    c.clearStatus();
    assert.equal(status.textContent,'');
  }
  assert.deepEqual(page.events(),!deny && consent==='analytics'
    ? [['wechat_id_copy',{inquiry_stage:'intent',inquiry_method:'wechat',inquiry_source:'wechat',cta_location:'product_page',page_language:'en',inquiry_product:'example'}]] : []);
}
Promise.all([checkWechat(null),checkWechat('necessary'),checkWechat('analytics'),checkWechat('analytics',true)])
  .catch(error=>{console.error(error);process.exitCode=1;});
