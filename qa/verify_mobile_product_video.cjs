const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('theme/assets/js/core.js','utf8');
const block=source.slice(source.indexOf('const luxMobileProductVideo ='),source.indexOf('const luxAutoplaySelector ='));
function setup(mobile=true, saveData=false){
  let callback;
  const context={luxIsMobile:mobile,luxSaveData:saveData,Promise,Boolean,Map,window:{IntersectionObserver:true},IntersectionObserver:class {constructor(fn){callback=fn;} observe(){}}, document:{readyState:'complete'},addEventListener(){}};
  vm.runInNewContext(block+';globalThis.init=initLuxVideo;',context);
  return {init:context.init, entries:entries=>callback(entries)};
}
function video(product=true){
  const listeners={}; const source={dataset:{src:'https://example.test/current.mp4'}};
  return {dataset:{},isConnected:true,poster:'https://example.test/current-poster.webp',plays:0,loads:0,pauses:0,source,
    closest:()=>product?{}:null,matches:()=>false,
    setAttribute(){},removeAttribute(){},querySelectorAll:()=>source.dataset.src?[source]:[],
    addEventListener:(name,fn)=>{listeners[name]=fn;},listeners,
    load(){this.loads++;},play(){this.plays++;return this.reject?Promise.reject(new Error('Autoplay blocked')):Promise.resolve();},pause(){this.pauses++;}};
}
(async()=>{
 const mobile=setup();const a=video(),b=video();
 mobile.init(a);mobile.init(b);
 assert.equal(a.loads+b.loads,0);assert(a.controls&&b.controls);assert.equal(a.preload,'none');
 mobile.entries([{target:a,isIntersecting:true,intersectionRatio:1},{target:b,isIntersecting:true,intersectionRatio:1}]);
 await Promise.resolve();
 assert.equal(a.loads,1);assert.equal(b.loads,0);assert.equal(a.plays,1);assert.equal(b.plays,0);
 mobile.entries([{target:a,isIntersecting:false,intersectionRatio:0},{target:b,isIntersecting:true,intersectionRatio:1}]);
 await Promise.resolve();
 assert.equal(a.dataset.luxVideoVisible,undefined);assert.equal(a.autoplay,false);assert.equal(b.plays,1);
 assert.equal(a.poster,'https://example.test/current-poster.webp');
 const c=video();c.reject=true;mobile.init(c);
 mobile.entries([{target:b,isIntersecting:false,intersectionRatio:0},{target:c,isIntersecting:true,intersectionRatio:1}]);
 await Promise.resolve();await Promise.resolve();
 assert(c.controls&&c.dataset.luxPlayBlocked==='true','Native play remains available after browser rejection');
 const saver=setup(true,true),manual=video();saver.init(manual);saver.entries([{target:manual,isIntersecting:true,intersectionRatio:1}]);
 assert.equal(manual.loads,0);manual.listeners.pointerdown();assert.equal(manual.loads,1);assert.equal(manual.plays,0);
 const desktop=setup(false),d=video(),e=video();desktop.init(d);desktop.init(e);
 desktop.entries([{target:d,isIntersecting:true,intersectionRatio:1},{target:e,isIntersecting:true,intersectionRatio:1}]);
 assert.equal(d.plays+e.plays,2);assert.equal(d.controls,false);
 console.log('PASS poster-first mobile product video, one visible autoplay, offscreen pause, rejected autoplay controls, data saver and unchanged desktop playback.');
})().catch(error=>{console.error(error);process.exitCode=1;});
