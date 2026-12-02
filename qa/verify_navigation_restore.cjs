const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('assets/js/core.js', 'utf8');
const handlers = {};
const classes = new Set(['lux-menu-open']);
const nav = new Set(['open']);
let restoredScroll;
const context = {
  document: {body:{classList:{contains: c=>classes.has(c), remove:c=>classes.delete(c)},style:{removeProperty(){}}}},
  window: {scrollTo:(_x,y)=>{restoredScroll=y;},addEventListener:(event,handler)=>{handlers[event]=handler;}},
  luxNav:{classList:{toggle:(c,on)=>on?nav.add(c):nav.delete(c)},querySelectorAll:()=>[]},
  luxHeader:{classList:{toggle(){}}},
  luxMenu:{setAttribute(){},dataset:{open:'关闭',closed:'菜单'}},
  menuScrollY: 400,
};
const start = source.indexOf('  const setOpen = (open) => {');
const end = source.indexOf('  luxMenu.addEventListener("click"',start);
vm.runInNewContext(source.slice(start,end),context);
assert.equal(typeof handlers.pageshow,'function');
handlers.pageshow({persisted:false});
assert(classes.has('lux-menu-open') && nav.has('open'), 'a late initial page load must not close a menu the visitor just opened');
handlers.pageshow({persisted:true});
assert(!classes.has('lux-menu-open') && !nav.has('open'));
assert.equal(restoredScroll,400);
assert(!source.includes('link.rel = "prefetch"'));
assert(fs.readFileSync('scripts/build-luxureat-theme.mjs','utf8').includes("add_filter('wp_speculation_rules_configuration', '__return_null')"));
console.log('Back/forward restore clears the fixed menu; document prefetch is disabled in source and WordPress.');
