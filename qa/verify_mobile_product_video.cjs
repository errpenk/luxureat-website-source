const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('theme/assets/js/core.js','utf8');
const block=source.slice(source.indexOf('const luxFirstVisitDialog ='),source.indexOf('const luxContentTriggerSelector ='))
  +source.slice(source.indexOf('const loadLuxVideoPoster ='),source.indexOf('const luxAutoplaySelector ='));
function setup(mobile=true){
  const observers=[];
  const context={luxIsMobile:mobile,Promise,luxNearbyImagePending:()=>false,luxBackgroundSource:(video)=>mobile && video.dataset.luxPosterMobile || video.dataset.luxPoster,window:{IntersectionObserver:true},IntersectionObserver:class {constructor(fn,options){observers.push({fn,options});} observe(){} unobserve(){}}, document:{readyState:'complete'},addEventListener(){}};
  vm.runInNewContext(block+';globalThis.init=initLuxVideo;globalThis.start=startLuxVideo;',context);
  return {pending:value=>{context.luxNearbyImagePending=()=>value;},init:context.init,start:context.start,entries:entries=>observers[1].fn(entries),posterEntries:entries=>observers[0].fn(entries,{unobserve(){}}),observers};
}
function video(){
  const listeners={}; const source={dataset:{src:'https://example.test/current.mp4'}};
  return {dataset:{},isConnected:true,controls:true,preload:'none',poster:'https://example.test/current-poster.webp',plays:0,loads:0,pauses:0,source,
    matches:()=>false,getAttribute(name){return name==='poster'?this.poster:null;},setAttribute(){},removeAttribute(){},querySelectorAll:()=>source.dataset.src?[source]:[],
    addEventListener:(name,fn)=>{listeners[name]=fn;},listeners,
    load(){this.loads++;},play(){this.plays++;return this.reject?Promise.reject(new Error('Autoplay blocked')):Promise.resolve();},pause(){this.pauses++;}};
}
(async()=>{
 for(const isMobile of [true,false]){
  const player=setup(isMobile),a=video(),b=video();player.init(a);player.init(b);
  assert.equal(a.loads+b.loads,0);assert(!a.controls&&!b.controls);assert.equal(a.preload,'none');
  player.entries([{target:a,isIntersecting:true},{target:b,isIntersecting:true}]);
  await Promise.resolve();
  assert.equal(a.loads+b.loads,2);assert.equal(a.plays+b.plays,2);assert(a.muted&&a.playsInline&&!a.autoplay);assert.equal(a.dataset.luxAutoplay,'');
  player.entries([{target:a,isIntersecting:false}]);
  assert.equal(a.dataset.luxVideoVisible,undefined);assert.equal(a.pauses,1);
  assert.equal(a.poster,'https://example.test/current-poster.webp');
  const deferred=video();deferred.poster='';deferred.dataset.luxPoster='https://example.test/own-frame.webp';deferred.dataset.luxPosterMobile='https://example.test/own-frame-small.webp';player.init(deferred);
  assert.equal(deferred.poster,'','Offscreen posters do not compete for images');
  player.posterEntries([{target:deferred,isIntersecting:true}]);
  assert.equal(deferred.poster,`https://example.test/own-frame${isMobile?'-small':''}.webp`);assert.equal(deferred.loads,0,'Poster prefetch does not download the video');
  assert.equal(player.observers[0].options.rootMargin,'800px 0px');
  if (isMobile) {
    const waiting=video();waiting.poster='';player.init(waiting);player.pending(true);player.posterEntries([{target:waiting,isIntersecting:true}]);
    assert.equal(waiting.loads,0,'Metadata must not compete with pending mobile pictures');player.pending(false);
  }
  const bare=video();bare.poster='';player.init(bare);player.posterEntries([{target:bare,isIntersecting:true}]);
  assert.equal(bare.preload,'metadata');assert.equal(bare.loads,1);assert.equal(bare.plays,0,'Posterless metadata warming never autoplays offscreen');
  player.entries([{target:bare,isIntersecting:true}]);assert.equal(bare.plays,1,'Visible video still autoplays without a player UI');

  const c=video();c.reject=true;player.init(c);player.entries([{target:c,isIntersecting:true}]);
  await Promise.resolve();await Promise.resolve();
  assert(c.dataset.luxPlayBlocked==='true'&&!c.controls);
  c.reject=false;player.start(c);await Promise.resolve();assert.equal(c.plays,2);
 }
 console.log('PASS mobile/desktop muted inline autoplay without controls, offscreen pause, own poster preservation and retry after browser rejection.');
})().catch(error=>{console.error(error);process.exitCode=1;});

for (const mobile of [true,false]) {
  const sources = [{media:'(max-width:640px)',dataset:{src:'phone.m4v'}},{media:'',dataset:{src:'wide.mp4'}}];
  const welcome=new EventTarget(),guide=new EventTarget();
  let mounted=true,auto=false;
  const document={readyState:'complete',querySelector(selector){
    if(selector==='body > dialog.lux-welcome') return mounted?welcome:null;
    assert.equal(selector,'body > #purchase-tab[data-auto-at-top]');
    return auto?{shadowRoot:{querySelector:()=>guide}}:null;
  }};
  const hero=video();hero.matches=()=>true;hero.querySelectorAll=()=>sources;
  const context={window:{},document,luxIsMobile:mobile,matchMedia:()=>({matches:mobile}),hero,Promise};
  vm.runInNewContext(block+';initLuxVideo(hero)',context);
  assert.equal(hero.plays,0);
  assert.equal(hero.loads,0);
  mounted=false;auto=true;
  welcome.dispatchEvent(new Event('close'));
  assert.equal(hero.loads,0,'The hero does not compete with the guide photo after the welcome closes');
  auto=false;
  guide.dispatchEvent(new Event('close'));
  assert.equal(hero.src,mobile?'phone.m4v':'wide.mp4');
  assert.equal(hero.loads,1);
  assert.equal(hero.plays,1);
  assert(sources.every(source=>!source.src));
}
