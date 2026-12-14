const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/core.js', 'utf8');
const config = source.slice(source.indexOf('const luxNavigation ='), source.indexOf('const luxHeader ='));
const start = source.indexOf('  const pageItems = Array.from(');
const build = source.slice(start, source.indexOf('  const pageHref =', start));
function items(language, links) {
  const context = {URL, language, location: {href: 'https://example.test/'}, luxNav: {querySelectorAll: selector => {
    assert.equal(selector, ':scope > a');
    return links.map(([href, textContent, sections]) => ({href, textContent, dataset: sections === undefined ? {} : {luxNavSections: sections}}));
  }}};
  vm.runInNewContext(config + build + '\nresult = pageItems;', context);
  return JSON.parse(JSON.stringify(context.result));
}
const zh = items('zh', [['/', '首页'], ['/about-us/', '当前标题'], ['/our-vision/', '新页面'], ['/product/', '我们的产品']]);
assert.deepEqual(zh.map(x => x.slice(0, 2)), [['index.html', '首页'], ['about-us.html', '当前标题'], ['our-vision.html', '新页面'], ['product.html', '我们的产品']]);
assert(zh[1][2].some(x => x[1] === 'brand-promise'));
assert.deepEqual(zh[0][2].at(-1), ['可验证评价', 'verified-reviews']);
assert.deepEqual(items('en', [['/en/', 'Home']])[0][2].at(-1), ['Verified Reviews', 'verified-reviews']);
assert.deepEqual(zh[2][2], []);
assert.equal(items('zh', [['/', '首页']]).length, 1, 'Do not restore links withheld by the server');
assert.deepEqual(items('en', [['/en/', 'Home'], ['/en/our-vision/', 'Current title']]).map(x => x.slice(0, 2)), [['index.html', 'Home'], ['our-vision.html', 'Current title']]);
assert.equal(items('en', [['../en/product.html', 'Products']])[0][0], 'product.html');
console.log('PASS native navigation titles, order, visibility, new pages and existing submenus.');

const nativeSections = [["Current section", "alpha"], ["Another section", "beta"]];
assert.deepEqual(items('zh', [['/our-vision/', 'Native page', JSON.stringify(nativeSections)]])[0][2], nativeSections);
assert.deepEqual(items('en', [['/en/our-vision/', 'Native page', JSON.stringify(nativeSections)]])[0][2], nativeSections);
for (const value of ['[]', '{}', 'invalid', '[["Bad", "javascript:alert(1)"], ["", "alpha"], ["Missing"]]']) {
  assert.deepEqual(items('zh', [['/about-us/', 'Page', value]])[0][2], [], 'Invalid or cleared native sections never restore old submenu links');
}
console.log('PASS native submenu labels, anchor validation and intentionally empty navigation.');

const footerBlock=source.slice(source.indexOf('  const footerNav ='),source.indexOf('  const pairedPage ='));
const footerLink=(href,native=false)=>({href,textContent:'Old title',removed:false,attributes:{'aria-current':'page'},hasAttribute:name=>native&&name==='data-lux-native-page',setAttribute(name,value){this.attributes[name]=value;},removeAttribute(name){delete this.attributes[name];},remove(){this.removed=true;}});
const footerLinks=[footerLink('/product/'),footerLink('/new/',true),footerLink('/withdrawn/')];
vm.runInNewContext(footerBlock,{URL,Map,pageItems:[['product.html','Current product title']],pageHref:()=>'/product/',location:{href:'https://example.test/new/',pathname:'/new/'},document:{querySelector:()=>({querySelectorAll:()=>footerLinks})}});
assert.equal(footerLinks[0].textContent,'Current product title');assert.equal(footerLinks[0].attributes['aria-current'],undefined);
assert(!footerLinks[1].removed && footerLinks[1].attributes['aria-current']==='page');
assert(footerLinks[2].removed,'Do not resurrect destinations withheld from published navigation');
console.log('PASS footer preserves its native extra destination, current titles and publication filtering.');
const detailFooter=[footerLink('/product/')];
vm.runInNewContext(footerBlock,{URL,Map,pageItems:[['product.html','Current product title']],pageHref:()=>'/product/',location:{href:'https://example.test/product/current/',pathname:'/product/current/'},document:{querySelector:()=>({querySelectorAll:()=>detailFooter})}});
assert.equal(detailFooter[0].attributes['aria-current'],'page','Keep the parent product highlight on product detail pages');
