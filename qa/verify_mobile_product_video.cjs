const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('theme/assets/js/core.js','utf8');
const block=source.slice(source.indexOf('const prepareLuxVideo ='),source.indexOf('const luxAutoplaySelector ='));
function setup(mobile=true){
  let callback;
  const context={luxIsMobile:mobile,Promise,window:{IntersectionObserver:true},IntersectionObserver:class {constructor(fn){callback=fn;} observe(){}}, document:{readyState:'complete'},addEventListener(){}};
  vm.runInNewContext(block+';globalThis.init=initLuxVideo;globalThis.start=startLuxVideo;',context);
  return {init:context.init,start:context.start,entries:entries=>callback(entries)};
}
function video(){
  const listeners={}; const source={dataset:{src:'https://example.test/current.mp4'}};
  return {dataset:{},isConnected:true,controls:true,preload:'none',poster:'https://example.test/current-poster.webp',plays:0,loads:0,pauses:0,source,
    matches:()=>false,setAttribute(){},removeAttribute(){},querySelectorAll:()=>source.dataset.src?[source]:[],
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
  const c=video();c.reject=true;player.init(c);player.entries([{target:c,isIntersecting:true}]);
  await Promise.resolve();await Promise.resolve();
  assert(c.dataset.luxPlayBlocked==='true'&&!c.controls);
  c.reject=false;player.start(c);await Promise.resolve();assert.equal(c.plays,2);
 }
 console.log('PASS mobile/desktop muted inline autoplay without controls, offscreen pause, own poster preservation and retry after browser rejection.');
})().catch(error=>{console.error(error);process.exitCode=1;});
