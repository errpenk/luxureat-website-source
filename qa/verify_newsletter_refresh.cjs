const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('theme/assets/js/engagement.js','utf8');
const start=source.indexOf('(() => {\n  const copy = {');
const code=source.slice(start,source.indexOf('\n(() => {\n  const icons =',start));
const listeners={},calls=[],proofs=[];let serial=0,mode='success',resets=0;
const feedback={textContent:'',dataset:{invalid:'Invalid email'},classList:{add(){},remove(){}}},button={disabled:false};
const email={value:'reader@example.test',validity:{valid:true},removeAttribute(){},setAttribute(){},focus(){}};
const form={matches:()=>true,elements:{email},querySelector:selector=>selector.includes('feedback')?feedback:button,reset(){resets++;}};
const context={URL,URLSearchParams,FormData:class{constructor(){return [['email',email.value]];}},
  location:{href:'https://example.test/long-open-page/'},window:{LuxureatNewsletter:{ajaxUrl:'https://example.test/wp-admin/admin-ajax.php',nonce:'expired',botChallenge:'expired'}},
  document:{addEventListener(type,fn){listeners[type]=fn;}},
  async createLuxBotProof(token){proofs.push(token);if(mode==='proof-error')throw Error('Local crypto failure');return {nonce:'a'.repeat(32),proof:1};},
  async fetch(url,options){
    calls.push({url,options});
    if(options.method!=='POST'){
      assert.equal(new URL(url).searchParams.get('action'),'luxureat_newsletter_challenge');
      assert.equal(new URL(url).searchParams.has('email'),false,'Refreshing credentials sends no email address');
      assert.equal(options.cache,'no-store');
      if(mode==='network-error')throw Error('Offline');
      if(mode==='bad-challenge')return{ok:true,json:async()=>({success:true,data:{nonce:123}})};
      return {ok:true,json:async()=>({success:true,data:{nonce:`fresh-${++serial}`,botChallenge:`challenge-${serial}`}})};
    }
    assert.equal(options.body.get('nonce'),`fresh-${serial}`);assert.equal(options.body.get('bot_challenge'),`challenge-${serial}`);
    if(mode==='post-error')return{ok:false,json:async()=>({success:false,data:{message:'Try again'}})};
    return {ok:true,json:async()=>({success:true,data:{message:'Local mock success'}})};
  }};
vm.runInNewContext(code,context);
const submit=()=>listeners.submit({target:form,preventDefault(){}});
(async()=>{
  await submit();assert.equal(resets,1);assert.equal(button.disabled,false);assert.equal(proofs[0],'challenge-1');
  mode='post-error';await submit();assert.equal(resets,1);assert.equal(button.disabled,false);assert.equal(feedback.textContent,'Try again');
  mode='success';await submit();assert.equal(resets,2);assert.equal(proofs.at(-1),'challenge-3','Retry obtains another fresh challenge');
  for(const failure of ['network-error','bad-challenge','proof-error']){
    mode=failure;const posts=calls.filter(c=>c.options.method==='POST').length;
    await submit();assert.equal(calls.filter(c=>c.options.method==='POST').length,posts);assert.equal(button.disabled,false);
  }
  email.validity.valid=false;const count=calls.length;await submit();assert.equal(calls.length,count);assert.equal(feedback.textContent,'Invalid email');
  assert.equal(calls.filter(c=>c.options.method==='POST').length,3,'Only explicit submits make one subscription attempt each');
  console.log('PASS fresh credentials on submit/retry, no email in refresh, failures recover controls, invalid email blocked; all network replies mocked.');
})().catch(error=>{console.error(error);process.exitCode=1;});
