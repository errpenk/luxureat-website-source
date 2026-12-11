const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('theme/assets/js/products.js', 'utf8');
const start = source.indexOf('  filterButtons.forEach((button) => {');
const block = source.slice(start, source.indexOf('  search?.addEventListener', start));
for (const mobile of [false, true]) for (const reduced of [false, true]) {
  const events = {}, scrolls = [], closed = [], frames = [];
  const buttons = ['all','category-a','category-b'].map(value => ({dataset:{caviarFilter:value,caviarFilterGroup:'category'},classList:{toggle(){}},setAttribute(name,value){this[name]=value;},addEventListener(type,fn){events[value]=fn;}}));
  const activeFilters = {category:new Set(),type:new Set()};
  let page=3;
  const context = {filterButtons:buttons,activeFilters,activeButtonClasses:[],inactiveButtonClasses:[],mobileFilters:{matches:mobile},matchingItems:[{}],document:{querySelector:()=>({getBoundingClientRect:()=>({bottom:78})})},controls:{getBoundingClientRect:()=>({height:mobile?216:80})},grid:{style:{},scrollIntoView:options=>scrolls.push(options)},applyFilter(){page=1;},setFiltersOpen:open=>closed.push(open),requestAnimationFrame:fn=>frames.push(fn),matchMedia:()=>({matches:reduced})};
  vm.runInNewContext(block,context);
  for (const key of ['category-a','category-b','category-b','all']) {
    events[key]();assert.equal(page,1);assert.equal(scrolls.length,frames.length-1,'Scroll waits for the filtered grid layout');frames.at(-1)();
    assert.equal(scrolls.at(-1).block,'start');assert.equal(scrolls.at(-1).behavior,reduced?'auto':'smooth');
  }
  assert.equal(context.grid.style.scrollMarginTop,mobile?'310px':'174px','The first row clears the header and the full responsive toolbar');
  assert.equal(scrolls.length,4,'Every category click scrolls, including the selected category and All');
  assert.equal(activeFilters.category.size,0);
  assert.deepEqual(closed,mobile?[false,false,false,false]:[],'Only a mobile filter overlay closes; desktop navigation remains available');
  context.matchingItems=[];events['category-a']();assert.equal(frames.length,4,'Empty results retain the existing empty-state scroll');
}
console.log('PASS category replacement, All, repeated clicks, deferred first-row scroll, reduced motion and desktop/mobile filters.');
