const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/core.js', 'utf8');
const block = source.slice(source.indexOf('const initLuxScrollReveal ='), source.indexOf('document.querySelectorAll("[data-cert-quote-carousel]")'));
function node({parent = null, reader = false, protectedUI = false, protectedChild = false, controlChild = false, height = 100, top = 100, width = 300, tag = "div", position = "static", backgroundAttachment = "scroll", protectedSelector = ""} = {}) {
  const classes = new Set();
  const element = {classes, parent, protectedUI, protectedChild, position, backgroundAttachment, protectedSelector, style: {values: {}, setProperty(key,value){this.values[key]=value;}},
    getBoundingClientRect: () => ({width, height, top, bottom: top + height}),
    matches: selector => selector.split(", ").includes(tag),
    querySelectorAll: () => [],
    querySelector: selector => protectedChild || (controlChild && selector.includes("button")) ? {} : null,
    closest(selector) {
      if (selector.startsWith('.lux-reader-body,')) return reader || null;
      if (selector.startsWith('main,')) return this;
      for (let p = this; p; p = p.parent) {
        if (selector === '.lux-section-motion' ? p.classes.has('lux-section-motion') : p.protectedUI || (p.protectedSelector && selector.includes(p.protectedSelector))) return p;
      }
      return null;
    },
    classList: {
      contains: value => classes.has(value), add: (...values) => values.forEach(value => classes.add(value)),
      remove: (...values) => values.forEach(value => classes.delete(value)),
      toggle: (value, yes) => yes ? classes.add(value) : classes.delete(value),
    },
  };
  return element;
}
function run({phone = false, product = false, reduced = false, supported = true, height = 800, editorial = false} = {}) {
  const card = node({controlChild: true, tag:"h2"}), text = node({tag:"p"}), nested = node({parent: card, tag:"p"}), offscreen = node({top: height + 100, tag:"p"});
  const ui = node({protectedUI: true}), timeline = node({protectedUI: true}), portrait = node({protectedUI: true});
  const large = node({height: height * 2}), largeText = node({parent: large, tag:"p"}), hidden = node({width: 0});
  const uiContainer = node({protectedChild: true});
  const image = node({tag: "img", height: height * 2}), video = node({tag: "video"});
  const fixedBackground = node({backgroundAttachment: "fixed"});
  const sourcing = node({tag:"img", protectedSelector:"#sourcing-export"}), market = node({tag:"img", protectedSelector:"#market-entry"});
  const backdrop = node({tag: "video", position: "absolute"}), sticky = node({position: "sticky"});
  const tallText = node({tag: "p", height: height * 2});
  const media = [image, video, backdrop, sourcing, market];
  const items = [card, nested, text, offscreen, ui, timeline, portrait, large, largeText, hidden, uiContainer, sticky, tallText, fixedBackground];
  const area = {querySelectorAll: selector => items.filter(item => item.matches(selector))};
  const observers = [];
  const bodyClasses=new Set();
  const document = {body:{classList:{add:value=>bodyClasses.add(value)}}, documentElement: {clientHeight: height},
    querySelector: selector => selector.startsWith("body.lux-recipe-page") ? (editorial ? {} : null) : (product ? {} : null),
    querySelectorAll: selector => {
      if (selector === 'img, video') return media;
      if (selector.includes('.timeline')) return [timeline, portrait];
      assert(selector.includes('body > header:not(.lux-header)'), 'Standalone hero content is included without animating navigation');
      return [area];
    },
  };
  const context = {document, window: supported ? {IntersectionObserver: true} : {}, matchMedia: query => ({matches: query.includes("max-width") ? phone : reduced}),
    getComputedStyle: element => ({position: element.position, backgroundAttachment: element.backgroundAttachment}),
    MutationObserver: class {constructor(callback){context.mutate=callback;}observe(){}},
    IntersectionObserver: class {constructor(callback, options) {this.callback = callback; this.options = options; this.targets = []; observers.push(this);} observe(element) {this.targets.push(element);}}};
  vm.runInNewContext(block + '\ninitLuxScrollReveal();', context);
  return {context, card, text, nested, offscreen, ui, timeline, portrait, large, largeText, hidden, uiContainer, image, video, backdrop, sticky, tallText, fixedBackground, sourcing, market, bodyClasses, observers};
}
const phone = run({phone:true});
assert.equal(phone.observers.length, 1, 'Only the dedicated timeline observer remains on phones');
assert(!phone.image.classes.has('lux-section-motion') && !phone.text.classes.has('lux-section-motion'));
for (const height of [800, 900]) {
  const r = run({height}), motion = r.observers.at(-1);
  assert.equal(motion.options.rootMargin, "0px", "Never fade text while it is still within the reading viewport");
  assert.deepEqual(motion.targets, [r.card, r.text, r.offscreen, r.largeText, r.tallText, r.image, r.video, r.backdrop]);
  assert(r.image.classes.has('is-section-media') && r.video.classes.has('is-section-media'), 'Standalone and tall media receive motion');
  assert(r.backdrop.classes.has('is-section-backdrop'), 'Positioned media fades without moving its background edges');
  assert.deepEqual([r.image,r.video,r.backdrop].map(e=>e.style.values['--lux-media-offset']), ['-18px','18px','-18px'], 'Media alternates its entrance direction without changing layout');
  assert(!r.sourcing.classes.has('lux-section-motion') && !r.market.classes.has('lux-section-motion'), 'The two specified China-service images stay unchanged');
  assert(!r.fixedBackground.classes.has('lux-section-motion'), 'Fixed parallax backgrounds never enter a transformed wrapper');
  assert(!r.sticky.classes.has('lux-section-motion'), 'Sticky positioning is preserved');
  for (const item of [r.card, r.text, r.tallText, r.image, r.video]) {
    assert(item.classes.has('is-section-visible') && item.classes.has('is-section-restored'), 'First paint must survive delayed motion initialization');
  }
  assert(!r.offscreen.classes.has('is-section-restored'), 'Below-fold elements still animate');
  motion.callback([{target:r.card, isIntersecting:true, boundingClientRect:r.card.getBoundingClientRect()}]);
  assert(r.card.classes.has('is-section-visible'), 'Initial text becomes readable on the first observation');
  assert(!r.offscreen.classes.has('is-section-visible'), 'Below-fold content prepares for entry');
  assert(!r.nested.classes.has('lux-section-motion'), 'No nested/doubled fades');
  assert(!r.large.classes.has('lux-section-motion'), 'Large containers stay still while their children animate');
  assert(!r.ui.classes.has('lux-section-motion') && !r.uiContainer.classes.has('lux-section-motion'), 'Component choreography is untouched');
  assert(r.timeline.classes.has('lux-scroll-reveal') && r.portrait.classes.has('lux-scroll-reveal'), 'Existing timeline and portrait observers remain');
  for (const visible of [true, false, true]) {
    motion.callback(motion.targets.map((target, index) => ({target, isIntersecting: visible, boundingClientRect: {top: index * 20, left: 0, bottom: visible ? 100 : -10}, rootBounds: {top: 0}})));
    if (!visible) assert(motion.targets.every(target => target.style.values['--lux-reveal-delay'] === '0ms'), 'Exit never waits on the entry stagger');
    for (const target of motion.targets) assert.equal(target.classes.has('is-section-visible'), visible);
  }
  assert(motion.targets.every(target => !target.classes.has('is-section-restored')), 'Normal motion resumes after leaving the viewport');
  assert.deepEqual(motion.targets.map(target => target.style.values['--lux-reveal-delay']), ['0ms','75ms','150ms','225ms','300ms','0ms','90ms','180ms'], 'Paragraphs start in order independently of media');
  const added=node({tag:'img'});added.nodeType=1;r.context.mutate([{addedNodes:[added]}]);
  assert(added.classes.has('is-section-media'), 'Media added by a popup reader gets the same stagger');
  const unhidden=node({tag:'video'});r.context.mutate([{type:'attributes',target:unhidden}]);
  assert(unhidden.classes.has('is-section-media'), 'Pagination and reader reopening initialize newly unhidden media');
  vm.runInNewContext('initLuxScrollReveal();', r.context);
  assert.equal(r.observers.at(-1).targets.length, 0, 'Repeated initialization never stacks observers on existing targets');
}
const productResult=run({product:true});
assert(productResult.text.classes.has('lux-section-motion'), 'Plain product-page text uses the same paragraph motion');
const productParagraph=node({tag:'p',protectedSelector:'.lux-product-detail'});productParagraph.nodeType=1;
productResult.context.mutate([{addedNodes:[productParagraph]}]);
assert(productParagraph.classes.has('lux-section-motion'), 'Dynamically loaded product descriptions use paragraph motion while controls remain excluded');
for (const options of [{reduced:true}, {supported:false}]) assert.equal(run(options).observers.length, 0, 'Reduced-motion and unsupported browsers remain readable without added motion');
assert(!fs.readFileSync('theme/assets/js/new-arrivals.js','utf8').includes('item.classList.add("lux-new-reveal")'), 'New arrivals uses the same content entrance system');
const catalogueCSS = fs.readFileSync('theme/assets/css/import-export-catalogues.css', 'utf8');
assert(/\.lux-catalogue-preview\s*\{[^}]*object-fit: cover/s.test(catalogueCSS), 'All catalogue preview images fill their containers');
console.log('PASS unified repeatable content motion, UI/timeline isolation, nested/large containers, mobile/desktop and product media, reduced-motion and parallax exclusions.');

const editorialResult=run({editorial:true});
const exhibitionImage=node({tag:'img',protectedSelector:'.lux-home-exhibition-card'});exhibitionImage.nodeType=1;
editorialResult.context.mutate([{addedNodes:[exhibitionImage]}]);
assert(!exhibitionImage.classes.has('lux-section-motion'), 'Home exhibition card images stay visible without scroll entrance or exit motion');
const galleryImage=node({tag:'img',protectedSelector:'.lux-product-gallery'});galleryImage.nodeType=1;
editorialResult.context.mutate([{addedNodes:[galleryImage]}]);
assert(!galleryImage.classes.has('lux-section-motion'), 'The sticky product image moves as one group with its centered thumbnails');
assert.equal(editorialResult.bodyClasses.size,0, 'No page-specific motion override is needed');
const addedParagraph=node({tag:'p'});addedParagraph.nodeType=1;
editorialResult.context.mutate([{addedNodes:[addedParagraph]}]);
assert(addedParagraph.classes.has('lux-section-motion'), 'Late-loaded paragraphs join the same observer on every page');
const readerParagraph=node({reader:true, tag:'p', top:750, height:30});readerParagraph.nodeType=1;
const readerImage=node({reader:true, tag:'img', top:750, height:30});readerImage.nodeType=1;
editorialResult.context.mutate([{addedNodes:[readerParagraph,readerImage]}]);
const readerObserver=editorialResult.observers.at(-1);
assert.equal(readerObserver.options.rootMargin, '0px', 'Reader content can reveal all the way to the bottom edge');
assert.deepEqual(readerObserver.targets.slice(-2), [readerParagraph,readerImage], 'Reader text and media use the same full-viewport observer');
readerObserver.callback(readerObserver.targets.map(target=>({target,isIntersecting:true,boundingClientRect:{bottom:780},rootBounds:{top:0}})));
assert(readerParagraph.classes.has('is-section-visible') && readerImage.classes.has('is-section-visible'), 'Footer links and media reveal even below the ordinary page animation boundary');

const panel = {scrollTop:0};
const lines = Array.from({length:8}, (_,index)=>node({tag:index===0?'h5':'p',reader:panel,top:50+index*40}));
const add = items => editorialResult.context.mutate([{addedNodes:items.map(item=>Object.assign(item,{nodeType:1}))}]);
const entry = (target,height=100) => ({target,isIntersecting:height>0,intersectionRect:{height},boundingClientRect:target.getBoundingClientRect()});
add(lines);
readerObserver.callback([entry(addedParagraph),...lines.map(line=>entry(line)).reverse()]);
const delays = lines.map(line=>parseInt(line.style.values['--lux-reveal-delay']));
assert.equal(delays[0],0);
assert(delays.every((v,i)=>v<=300 && (!i||v>delays[i-1])), 'Even long batches remain ordered, without accumulating a slow queue');
readerObserver.callback([entry(lines[0],20)]);
assert(lines[0].classes.has('is-section-leaving'), 'A departing line softens near the edge');
readerObserver.callback([entry(lines[0],80)]);
assert(!lines[0].classes.has('is-section-leaving'), 'Reversing scroll restores text');
readerObserver.callback([entry(lines[0],0),entry(lines[1],0)]);
readerObserver.callback([entry(lines[1],10),entry(lines[0],10)]);
assert(!lines[0].classes.has('is-section-leaving') && lines[0].classes.has('is-section-visible'), 'Re-entry repeats the entrance');
panel.scrollTop=420;
const restored=node({tag:'blockquote',reader:panel});
add([restored]);
readerObserver.callback([entry(restored)]);
assert(restored.classes.has('is-section-restored'), 'Returning to text skips a second entrance at the saved position');
readerObserver.callback([entry(restored,0)]);
assert(!restored.classes.has('is-section-restored'), 'Restored paragraphs rejoin the ordinary sequence when scrolled out');
const grouped=node({tag:'dl > div'}), value=node({tag:'dd',parent:grouped});
const caption=node({tag:'figcaption'}), loading=node({tag:'p',protectedSelector:'.lux-reader-loading'});
add([grouped,value,caption,loading]);
assert(grouped.classes.has('lux-section-motion') && !value.classes.has('lux-section-motion'), 'A fact and its value enter together');
assert(caption.classes.has('lux-section-motion') && !loading.classes.has('lux-section-motion'), 'Captions participate while status messages stay immediate');
console.log('PASS ordered text entry, reversing edges, restored positions, fact groups and dynamic captions.');

const css = fs.readFileSync('theme/assets/css/market-services.css', 'utf8');
assert(/\.lux-faq-rail\s*\{\s*display: contents/s.test(css), 'The FAQ heading spans both columns without copying WordPress content');
assert(/#faq \.lux-ms-heading\s*\{[^}]*grid-column: 1 \/ -1;[^}]*text-align: center/s.test(css));
assert(/\.lux-faq-scroll-visual\s*\{[^}]*grid-row: 2/s.test(css));
assert(/\.lux-faq-content\s*\{[^}]*grid-row: 2/s.test(css), 'Image and search start on the same row');
console.log('PASS paragraph/media staggering, viewport-edge readability, dynamic content, and centered FAQ grid.');
const faqRow = node({tag:'.lux-vision-page .tc-faq > details'});
const answer = node({tag:'p',parent:faqRow});
add([faqRow,answer]);
assert(faqRow.classes.has('lux-section-motion') && !answer.classes.has('lux-section-motion'), 'Each FAQ row reveals once as a unit');
