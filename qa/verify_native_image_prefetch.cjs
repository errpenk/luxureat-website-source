const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/core.js', 'utf8');
const block = source.slice(source.indexOf('const luxNativeLazyImages ='), source.indexOf('window.luxReaderLoadError ='));
let intersect, resize, mutate, options;
const image = (width, srcset='small.webp 300w, full.webp 1600w') => ({loading:'lazy', sizes:'auto, 100vw', srcset, closest:()=>null, getBoundingClientRect:()=>({width}), querySelectorAll:()=>[], matches:()=>true});
const images = [image(90), image(360), image(0), image(180, '')];
const observed=[], stopped=[], sizesObserved=[], sizesStopped=[];
class Element {}
vm.runInNewContext(block, {
  document:{querySelectorAll:selector=>{assert.equal(selector,'img[loading="lazy"]:not([data-lux-src])');return images;}, body:{}},
  luxAfterWelcomePhoto: fn=>fn(), luxIsMobile:true, luxSaveData:false, luxPhoneLookahead:true, Math, Element,
  window:{IntersectionObserver:true, ResizeObserver:true},
  IntersectionObserver:class {
    constructor(fn, config) {intersect=fn;options=config;}
    observe(image) {observed.push(image);}
    unobserve(image) {stopped.push(image);}
  },
  ResizeObserver:class {constructor(fn){resize=fn;} observe(image){sizesObserved.push(image);} unobserve(image){sizesStopped.push(image);}},
  MutationObserver:class {constructor(fn){mutate=fn;} observe(){}},
});
assert.deepEqual(observed, images);
assert.deepEqual(sizesObserved, images.slice(0, 3));
assert(images.every(i=>i.sizes==='auto, 100vw'), 'Registration should not force synchronous layout');
resize(sizesObserved.map(target=>({target})));
assert.equal(options.rootMargin, '1000px 0px 2400px');
assert.deepEqual(images.map(i=>i.sizes), ['auto, 90px','auto, 360px','auto, 100vw','auto, 100vw']);
intersect(images.map(target=>({target,isIntersecting:false})), {unobserve:image=>stopped.push(image)});
assert(images.every(image=>image.loading==='lazy'));
intersect(images.slice(0,2).map(target=>({target,isIntersecting:true})), {unobserve:image=>stopped.push(image)});
assert.equal(images[0].sizes,'90px');
assert.equal(images[1].loading,'eager');
images[0].getBoundingClientRect=()=>({width:120});
resize([{target:images[0]}]);
assert.equal(images[0].sizes,'120px');
const added=Object.assign(new Element(),image(175));
mutate([{addedNodes:[added],removedNodes:[]}]);
assert(sizesObserved.includes(added));
resize([{target:added}]);
assert(observed.includes(added) && added.sizes==='auto, 175px');
mutate([{addedNodes:[],removedNodes:[added]}]);
assert(stopped.includes(added) && sizesStopped.includes(added));
console.log('PASS real card widths before prefetch, resize, hidden/art-directed fallback, dynamic dialog images and observer cleanup.');

const bgSource = source.slice(source.indexOf('const luxBackgroundSource ='), source.indexOf('const loadLuxBackground ='));
const bgContext = {window:{devicePixelRatio:2}, luxSaveData:false, matchMedia:()=>({matches:false})};
vm.createContext(bgContext);
vm.runInContext(bgSource+'\nselectBackground=luxBackgroundSource;',bgContext);
const background={dataset:{luxBg:'full.webp',luxBgSrcset:'full.webp 1800w, card.webp 600w, large.webp 1024w',luxBgRatio:1.5},getBoundingClientRect:()=>({width:280,height:180})};
assert.equal(bgContext.selectBackground(background,'luxBg'),'card.webp','Small cards should not download a full background');
background.getBoundingClientRect=()=>({width:280,height:600});
assert.equal(bgContext.selectBackground(background,'luxBg'),'full.webp','Cover cropping still needs enough pixels for tall panels');
background.dataset.luxBgMobile='authored-mobile.webp';bgContext.matchMedia=()=>({matches:true});
assert.equal(bgContext.selectBackground(background,'luxBg'),'authored-mobile.webp','Preserve phone art direction');
bgContext.matchMedia=()=>({matches:false});background.dataset.luxBgSrcset='';
assert.equal(bgContext.selectBackground(background,'luxBg'),'full.webp','Unregistered media keeps its current source');
console.log('PASS background candidates use displayed width, density and cover ratio without replacing authored mobile media.');

const backgroundEntry = source.slice(source.indexOf('const observeLuxBackground ='), source.indexOf('luxAfterWelcomePhoto(() => luxLazyBackgrounds.forEach'));
let eager=0, deferred=0;
const backgroundEntryContext={loadLuxBackground:()=>eager++,backgroundObserver:{observe:()=>deferred++}};
vm.createContext(backgroundEntryContext);vm.runInContext(backgroundEntry+'\nglobalThis.observe=observeLuxBackground;',backgroundEntryContext);
backgroundEntryContext.observe({matches:()=>true});backgroundEntryContext.observe({matches:()=>false});
assert.equal(eager,1,'The fixed partnership background is assigned before scrolling');assert.equal(deferred,1,'Ordinary backgrounds keep lazy loading');

const waitSource = source.slice(source.indexOf('const luxFirstVisitDialog ='), source.indexOf('const luxContentTriggerSelector ='))
  + source.slice(source.indexOf('const luxAfterWelcomePhoto ='),source.indexOf('const luxLazyBackgrounds'));
for (const mode of ['absent','complete','load','error','close']) {
  const photo = new EventTarget();
  photo.complete = mode === 'complete';
  const dialog = new EventTarget();
  dialog.querySelector = () => photo;
  let starts = 0;
  vm.runInNewContext(waitSource + 'luxAfterWelcomePhoto(start);', {
    document:{querySelector:()=>mode === 'absent' ? null : dialog}, start:()=>starts++
  });
  assert.equal(starts, ['absent','complete'].includes(mode) ? 1 : 0);
  (mode === 'close' ? dialog : photo).dispatchEvent(new Event(mode));
  assert.equal(starts,1);
  dialog.dispatchEvent(new Event('close'));
  photo.dispatchEvent(new Event('load'));
  assert.equal(starts,1);
}
console.log('PASS lookahead resumes once on welcome image load, failure or dismissal.');

for (const mode of ['close','change','handoff','rotate-guide','direct','manual']) {
  const welcome = Object.assign(new EventTarget(), {dataset:{atTop:''}});
  const guide = Object.assign(new EventTarget(), {id:'purchase'});
  const host = {shadowRoot:{querySelector:selector => selector === '#purchase[open]' ? guide : null}};
  let mounted = !['direct','manual'].includes(mode);
  let auto = mode === 'direct';
  const document = {querySelector(selector) {
    if (selector === 'body.lux-home-page > dialog.lux-welcome') return mounted ? welcome : null;
    assert.equal(selector, 'body.lux-home-page > #purchase-tab[data-auto-at-top]');
    return auto ? host : null;
  }};
  const phone = Object.assign(new EventTarget(), {matches:true});
  let starts = 0;
  vm.runInNewContext(waitSource + 'luxAfterWelcomePhoto(start);', {
    document, matchMedia:()=>phone, start:()=>starts++
  });
  assert.equal(starts,mode === 'manual' ? 1 : 0,mode);
  if (mode === 'change') phone.dispatchEvent(new Event('change'));
  if (mounted) {
    mounted = false;
    auto = mode === 'handoff' || mode === 'rotate-guide';
    welcome.dispatchEvent(new Event('close'));
  }
  assert.equal(starts,auto ? 0 : 1,mode);
  if (mode === 'rotate-guide') {
    phone.dispatchEvent(new Event('change'));
    assert.equal(starts,1);
  }
  auto = false;
  guide.dispatchEvent(new Event('close'));
  phone.dispatchEvent(new Event('change'));
  assert.equal(starts,1,mode);
}
console.log('PASS phone lookahead waits through the automatic guide and resumes once on dismissal or rotation.');

for (const phone of [false,true]) for (const save of [false,true]) {
  const panel={}, observers=[], next=image(674), related=image(302), hero=image(483), card=image(414);
  for (const img of [next,related,hero,card]) {
    img.closest = selector => {
      if (img===card) return null;
      if (selector==='.lux-academy-reader' && phone) return {};
      if (selector==='.lux-reader-body') return panel;
      if (selector==='.lux-reader-related-media' && img===related) return {};
      if (selector.includes('.lux-reader-hero') && img===hero) return {};
      return null;
    };
  }
  let onMutation;
  vm.runInNewContext(block,{
    luxAfterWelcomePhoto:start=>start(),luxPhoneLookahead:phone && !save,luxIsMobile:phone,luxSaveData:save,
    document:{body:{},querySelectorAll:()=>[next,related,hero,card]},window:{IntersectionObserver:true},Element,
    IntersectionObserver:class {
      constructor(fn,config){observers.push(this);this.fn=fn;this.config=config;this.images=new Set();}
      observe(i){this.images.add(i);}
      unobserve(i){this.images.delete(i);}
    },
    MutationObserver:class {constructor(fn){onMutation=fn;}observe(){}}
  });
  assert(observers[0].images.has(card));
  if (save) {
    assert.equal(observers.length,1);assert.equal(related.loading,'lazy');continue;
  }
  assert.equal(observers.length,2);
  const local=observers[1];
  assert.equal(local.config.root,panel);
  assert(local.images.has(next) && !observers[0].images.has(next));
  assert.equal(hero.fetchPriority,'high');
  if (phone) {
    assert.equal(local.config.rootMargin,'400px 0px 1200px');
    assert(local.images.has(related));
    assert.equal(related.loading,'lazy');
    local.fn([{target:related,isIntersecting:true}],local);
  } else assert.equal(related.fetchPriority,'high');
  assert.equal(related.loading,'eager');assert.equal(related.sizes,'300px');
  local.fn([{target:next,isIntersecting:true}],local);
  assert.equal(next.loading,'eager');assert.equal(next.sizes,'674px');
  onMutation([{addedNodes:[],removedNodes:[Object.assign(new Element(),{querySelectorAll:()=>[hero,next]})]}]);
  assert.equal(local.images.size,0);
}
console.log('PASS phone article and desktop panel lookahead, thumbnail priorities, cleanup and reduced-data fallback.');

const priority=source.slice(source.indexOf('window.luxPrioritizeReaderImages ='),source.indexOf('const luxNativeLazyImages ='));
for (const mode of ['complete','error','timeout','cached','en','save','phone','related','phoneArticle']) {
 const imgs=Array.from({length:3},()=>Object.assign(new EventTarget(),{complete:mode==='cached'}));
 const classes=new Set();
 if(mode==='related') imgs.forEach(i=>i.complete=true);
 const thumbnail=Object.assign(new EventTarget(),{complete:false});
 const article={matches:selector=>mode==='phoneArticle' && selector==='.lux-academy-reader',querySelectorAll:selector=>selector==='.lux-reader-related-media img'?(['related','phoneArticle'].includes(mode)?[thumbnail]:[]):imgs,classList:{add:name=>classes.add(name),remove:name=>classes.delete(name)}};
 let timeout;
 const c={window:{},document:{documentElement:{lang:mode==='en'?'en':'zh-CN'}},luxSaveData:mode==='save',
  matchMedia:()=>({matches:!mode.startsWith('phone')}),setTimeout:(fn,delay)=>{assert(delay<=2500);timeout=fn;},clearTimeout:()=>{timeout=null;}};
 vm.runInNewContext(priority,c);
 c.window.luxPrioritizeReaderImages(article,'img');
 assert.equal(imgs[2].fetchPriority,undefined);
 if (mode==='phoneArticle') assert.equal(thumbnail.fetchPriority,undefined);
 if (['cached','en','save','phone'].includes(mode)) {assert.equal(classes.size,0);assert(!timeout);continue;}
 if (mode==='related') {
  assert.equal(thumbnail.fetchPriority,'high');assert.equal(classes.size,1);
  thumbnail.complete=true;thumbnail.dispatchEvent(new Event('load'));
  assert.equal(classes.size,0);assert(!timeout);continue;
 }
 assert.equal(imgs[0].fetchPriority,'high');assert.equal(classes.size,1);
 imgs[0].complete=true;imgs[0].dispatchEvent(new Event('load'));assert.equal(classes.size,1);
 if (mode==='timeout') timeout();
 else {imgs[1].complete=true;imgs[1].dispatchEvent(new Event(mode==='error'?'error':'load'));}
 assert.equal(classes.size,0);assert(!timeout);
}
console.log('PASS photo head start always restores the reader font stack on load, failure or timeout.');
{
 const prefix = 'https://example.test/fetch/';
 const fallback = fs.readFileSync('theme/assets/js/image-fallback.js','utf8').replace('__LUXUREAT_CDN__',prefix);
 const base = 'https://luxureat.cn/wp-content/uploads/2025/03/';
 const selected = base + 'sample-300.jpg?v=11';
 const set = selected + ' 300w, ' + base + 'sample.jpg?v=12 768w';
 const cdn = prefix + base + 'sample-300.jpg%3Fv%3D11';
 class HTMLImageElement {
   constructor() { Object.assign(this,{src:base+'sample.jpg',currentSrc:selected,srcset:set,sizes:'75vw'}); }
   removeAttribute(key) { assert.equal(key,'srcset'); this.srcset=''; }
 }
 function visit(sessionStorage) {
   const timers = new Set(), events = {};
   vm.runInNewContext(fallback, {HTMLImageElement,sessionStorage,
     document:{addEventListener(type, fn, capture) { assert.equal(capture,true);events[type]=target=>fn({target}); }},
     setTimeout(fn,ms){assert(ms>0 && ms<=2500);timers.add(fn);return fn;},
     clearTimeout(fn){timers.delete(fn);}
   });
   return {timers,...events};
 }
 for (const reason of ['error','timeout','disabled-storage']) {
   const storage = reason==='disabled-storage' ? undefined : {
     getItem(k){return this[k];},setItem(k,v){this[k]=v;}
   };
   const page = visit(storage);
   page.error({currentSrc:selected,srcset:set});
   for (const bad of [base+'sample.jpg', 'https://example.test/other.jpg?v=11',base+'other.jpg?v=22',base+'a.jpg?v=11&secret=1']) {
     const img = new HTMLImageElement();
     img.currentSrc = bad;
     page.error(img);
     assert.equal(img.srcset,set);
   }
   const img = new HTMLImageElement();
   page.load(img);
   assert.equal(img.srcset,set);
   page.error(img);
   assert.equal(img.srcset,cdn);
   assert.equal(page.timers.size,1);
   page.load(img);
   assert.equal(page.timers.size,0);
   assert.equal(img.srcset,cdn);
   const other = new HTMLImageElement();
   page.error(other);
   other.srcset = 'updated.jpg 400w';
   [...page.timers][0]();
   assert.equal(other.srcset,'updated.jpg 400w');
   const last = new HTMLImageElement();
   page.error(last);
   assert.equal(last.srcset,cdn);
   if (reason==='timeout') [...page.timers][0]();
   else page.error(last);
   assert.equal(page.timers.size,0);
   assert.equal(last.srcset,'');
   assert.equal(last.src,base+'sample.jpg');
   assert.equal(last.sizes,'75vw');
   page.error(last);
   assert.equal(last.srcset,'');
   const next = new HTMLImageElement();
   (storage ? visit(storage) : page).error(next);
   assert.equal(next.srcset,'');
 }
 console.log('PASS origin first, bounded image retries, reused elements and session fallback.');
}
