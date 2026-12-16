const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('theme/assets/js/core.js', 'utf8');
const code = source.slice(source.indexOf('function initLuxVisionCards('), source.indexOf('function initLuxHomeServiceCards()'));
let mobile = true, frames = [];
const listeners = {}, viewportListeners = {};
const cards = Array.from({length: 3}, (_, index) => {
  const state = new Set(), listeners = {};
  return {state, listeners, rect:{top:100 + index * 300,bottom:350 + index * 300},
    getBoundingClientRect() {return this.rect;}, addEventListener(type, fn) {listeners[type] = fn;}, classList: {
      contains: key => state.has(key), toggle: (key, on) => on ? state.add(key) : state.delete(key),
    }};
});
const context = {document: {querySelectorAll(selector) {assert.equal(selector, '.lux-vision-page .direction-card-media'); return cards;}},
  window:{innerHeight:800, addEventListener(type, fn) {listeners[type]=fn;},
    visualViewport:{height:800,offsetTop:0,addEventListener(type,fn) {viewportListeners[type]=fn;}}},
  requestAnimationFrame(fn) {frames.push(fn);},
  matchMedia(query) {assert.equal(query, '(max-width: 600px), (hover: none)'); return {matches:mobile};}};
vm.runInNewContext(code + '\ninitLuxVisionCards();', context);
const active = () => cards.map(card => card.state.has('is-active'));
function scroll(amount) {
  cards.forEach(card => {card.rect.top-=amount;card.rect.bottom-=amount;});
  listeners.scroll();
  while (frames.length) frames.shift()();
}
function click(card, action = false, extra = {}) {
  let prevented = false;
  card.listeners.click({detail:1,target:{closest:()=>action},preventDefault() {prevented=true;},...extra});
  return prevented;
}
assert.deepEqual(active(),[false,true,false],'Only the card crossing the viewport center reveals its action');
assert.equal(click(cards[0],true),true);
assert.equal(click(cards[0]),true);
assert.deepEqual(active(),[false,true,false],'Tapping an edge card cannot reveal its action');
assert.equal(click(cards[1],true),false,'The central action follows its native WordPress link');
assert.equal(click(cards[1]),true,'The image outside the action stays in preview');
scroll(270);
assert.deepEqual(active(),[false,false,false],'No action appears while the center is in the gap between cards');
scroll(30);
assert.deepEqual(active(),[false,false,true],'The next card reveals only when it reaches the center');
scroll(-300);
assert.deepEqual(active(),[false,true,false],'Scrolling back restores only the central action');
listeners.scroll();listeners.scroll();listeners.resize();
assert.equal(frames.length,1,'Repeated scroll events share one animation frame');frames.shift()();
context.window.visualViewport.height=500;
viewportListeners.resize();frames.shift()();
assert.deepEqual(active(),[true,false,false],'The visible viewport determines the center after the browser bars resize');
context.window.visualViewport.offsetTop=200;
viewportListeners.scroll();frames.shift()();
assert.deepEqual(active(),[false,true,false],'The visible viewport offset is respected');
for (const extra of [{detail:0},{metaKey:true},{ctrlKey:true},{shiftKey:true},{altKey:true}]) {
  assert.equal(click(cards[0],false,extra),false,'Keyboard and modified link navigation stay native');
}
mobile=false;listeners.resize();frames.shift()();
assert.deepEqual(active(),[false,false,false]);
assert.equal(click(cards[0]),false,'Desktop retains hover, focus and normal link navigation');
mobile=true;delete context.window.visualViewport;listeners.resize();frames.shift()();
assert.deepEqual(active(),[false,true,false],'The window height works without VisualViewport or IntersectionObserver');
console.log('PASS central card only, gaps, re-entry, edge taps, native links, viewport resize, frame batching and desktop/keyboard navigation.');

const tiles = Array.from({length:3}, (_,i)=>({top:80+i*230, getBoundingClientRect(){return {top:this.top,bottom:this.top+210};}}));
const display = [false,false,false];
const principles = new Map(tiles.map((tile,i)=>[tile, on=>{display[i]=on;}]));
const phone = {...context, principles, matchMedia:()=>({matches:mobile}), document:{querySelectorAll:()=>[]}};
vm.runInNewContext(code + '\ninitLuxVisionCards(principles);',phone);
assert.deepEqual(display,[false,true,false]);
function moveTiles(dy) {
  tiles.forEach(tile=>{tile.top-=dy;});
  listeners.scroll();frames.shift()();
}
moveTiles(-230);
assert.deepEqual(display,[true,false,false]);
moveTiles(125);
assert.deepEqual(display,[false,false,false], 'In a gutter all cards show their titles');
moveTiles(335);
assert.deepEqual(display,[false,false,true]);
moveTiles(-230);
assert.deepEqual(display,[false,true,false], 'Scrolling back selects the middle card again');
mobile=false; listeners.resize();frames.shift()();
assert.deepEqual(display,[false,false,false]);
display[0]=true; moveTiles(30);
assert.equal(display[0], true, 'Desktop scrolling does not cancel hover');
