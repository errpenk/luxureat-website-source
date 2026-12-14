const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('theme/assets/js/engagement.js', 'utf8');
const code = source.slice(source.indexOf('  let controller;'), source.indexOf('\n\n  document.addEventListener("click",'));
async function run({html = '<h2>Current native heading</h2><p>Current copy</p>', ok = true, cancel = false, paragraphs = []} = {}) {
  const c = {AbortController, endpoint:'/wp-json/luxureat/v1/shared/en/', copy:{loading:'Loading',unavailable:'Unavailable',close:'Close'}, luxEscapeCoreHtml:s=>s, body:{innerHTML:'',classList:{toggle(){}},setAttribute(){},removeAttribute(){},focus(){}}, panel:{classList:{toggle(){}},setAttribute(){},removeAttribute(){}}, closeButton:{}, modal:{hidden:true,classList:{toggle(){}}}, document:{body:{classList:{add(){},remove(){}}}}, requestAnimationFrame:fn=>fn(), fetch:async(url, options)=>{ c.call={url,options}; if(cancel)c.close(); return {ok,json:async()=>({html})}; }};
  c.body.querySelectorAll = selector => { assert.equal(selector, 'p'); return paragraphs; };
  c.document.createElement = tag => { assert.equal(tag, 'span'); return {}; };
  vm.createContext(c); vm.runInContext(code + '\nglobalThis.open = open; globalThis.close = close;', c);
  await c.open('privacy'); return c;
}
(async()=>{
  const current = await run(); assert(current.body.innerHTML.includes('Current copy')); assert.equal(current.call.url,'/wp-json/luxureat/v1/shared/en/privacy'); assert.equal(current.call.options.cache,'no-store');
  const plain = {textContent:'One\nPart two\n\nNext\n\n\nFinal', replaceChildren(...nodes) { this.nodes=nodes; }};
  const rich = {childElementCount:1, replaceChildren(){assert.fail('Do not flatten inline links');}};
  const legal = await run({paragraphs:[plain,rich]});
  assert(!legal.body.innerHTML.includes('Unavailable'));
  assert.equal(plain.nodes.map(node=>node.textContent ?? node).join(''), plain.textContent);
  assert.equal(plain.nodes.filter(node=>node.className==='lux-legal-paragraph').length,3);
  assert.equal((await run({html:''})).body.innerHTML,'');
  for(const options of [{ok:false},{html:null}]) {const c=await run(options); assert(c.body.innerHTML.includes('Unavailable')&&!c.body.innerHTML.includes('Current copy'));}
  const c=await run({cancel:true}); assert.equal(c.modal.hidden,true); assert(!c.body.innerHTML.includes('Current copy')); assert.equal(c.call.options.signal.aborted,true);
  const before=current.call; await current.open('unknown'); assert.equal(current.call,before);
  console.log('PASS native shared dialogs: fresh body, empty body, failure, close cancellation and known roles without historical copy.');
})().catch(error=>{console.error(error);process.exitCode=1;});
