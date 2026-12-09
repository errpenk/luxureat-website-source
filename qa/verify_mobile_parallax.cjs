const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('theme/assets/js/core.js','utf8');
const code=source.slice(source.indexOf('const initLuxMobileParallax ='),source.indexOf('const initLuxScrollReveal ='));
function run({mobile=true,reduced=false,empty=false}={}) {
 const events={},queries=[],frames=new Map();let sequence=0;
 const target={top:100,classes:new Set(),children:[],getBoundingClientRect(){return {top:this.top,height:300,bottom:this.top+300};},prepend(layer){this.children.unshift(layer);}};
 target.classList={add:key=>target.classes.add(key),remove:key=>target.classes.delete(key)};
 const context={document:{documentElement:{clientHeight:800},querySelectorAll:()=>empty?[]:[target],createElement:()=>({style:{},setAttribute(key,value){this[key]=value;},remove(){target.children.splice(target.children.indexOf(this),1);}})},
  window:{addEventListener:(type,fn,options)=>{events[type]=fn;assert(options.passive);}},
  matchMedia:query=>{const item={matches:query.includes('reduced-motion')?reduced:mobile,addEventListener:(type,fn)=>{item.change=fn;}};queries.push(item);return item;},
  requestAnimationFrame:fn=>{frames.set(++sequence,fn);return sequence;},cancelAnimationFrame:id=>frames.delete(id)};
 vm.runInNewContext(code+'\ninitLuxMobileParallax();',context);
 const flush=()=>{for(const [id,fn]of [...frames]){frames.delete(id);fn();}};
 return {target,events,queries,frames,flush};
}
const r=run();r.flush();const layer=r.target.children[0];
assert.equal(layer['aria-hidden'],'true');assert.equal(layer.style.transform,'translateY(27.00px)');
r.target.top=0;r.events.scroll();r.events.scroll();assert.equal(r.frames.size,1,'Coalesce scrolling into one animation frame');r.flush();assert.equal(layer.style.transform,'translateY(45.00px)');
r.target.top=-240;r.events.scroll();r.flush();assert.equal(layer.style.transform,'translateY(72.00px)','Clamp motion inside the 80px overscan to prevent exposed edges');
r.target.top=900;r.events.scroll();r.flush();assert.equal(layer.style.transform,'translateY(72.00px)','Skip offscreen paints');
r.events.resize();assert.equal(r.frames.size,1);r.queries[1].matches=true;r.queries[1].change();assert.equal(r.frames.size,0,'Cancel pending motion when the preference changes');assert.equal(r.target.children.length,0);assert(!r.target.classes.has('lux-mobile-parallax'));r.events.scroll();assert.equal(r.frames.size,0);
r.queries[1].matches=false;r.queries[1].change();assert.equal(r.target.children.length,1);
r.queries[0].matches=false;r.queries[0].change();assert.equal(r.target.children.length,0,'Desktop keeps native fixed backgrounds');
for(const options of [{mobile:false},{reduced:true},{empty:true}])assert.equal(run(options).target.children.length,0);
const css=fs.readFileSync('theme/integration.css','utf8');assert(css.includes('background-image: inherit;')&&css.includes('inset: -80px 0;'),'Lazy WordPress backgrounds flow into the cropped layer without copying business media URLs');
console.log('PASS mobile parallax movement, bounded overscan, frame coalescing, lazy backgrounds, offscreen skipping, desktop and reduced-motion cleanup.');
