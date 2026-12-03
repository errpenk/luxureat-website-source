const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const core=fs.readFileSync('assets/js/content-links.js','utf8');
function anchor({excluded=false,image=false,nav=false,editorial=false,protocol='https:'}={}) {
 const classes=new Set(),icons=[{remove(){this.removed=true;}}],children=[{nodeType:3,textContent:'阅读文章 ↗'}],appended=[];
 return {classList:{contains:x=>classes.has(x),add:x=>classes.add(x)},protocol,closest(selector){if(selector==='nav')return nav?{}:null;if(selector==='.lux-reader-article-links, .lux-product-downloads')return editorial?{}:null;return excluded?{}:null;},querySelector:()=>image?{}:null,querySelectorAll:()=>icons,childNodes:children,appendChild:x=>appended.push(x),classes,icons,children,appended};
}
const text=anchor(),pdf=anchor({nav:true,editorial:true}),footer=anchor({excluded:true}),picture=anchor({image:true}),navigation=anchor({nav:true}),email=anchor({protocol:'mailto:'});
const root={querySelectorAll:()=>[text,pdf,footer,picture,navigation,email]};
const context={document:{createElement:()=>({appendChild(x){this.arrow=x;}}),createElementNS:()=>({setAttribute(){}})},root};
const start=core.indexOf('const luxEditorialLinkSelector');const end=core.indexOf('styleLuxEditorialLinks();',start);
vm.runInNewContext(core.slice(start,end)+'\nstyleLuxEditorialLinks(root);styleLuxEditorialLinks(root);',context);
for(const link of [text,pdf]) {assert(link.classes.has('lux-content-link'));assert.equal(link.appended.length,1);assert.equal(link.children[0].textContent,'阅读文');assert.equal(link.appended[0].textContent,'章');assert(link.appended[0].arrow.innerHTML.includes('M7 17 17 7'));}
for(const link of [footer,picture,navigation,email]) assert.equal(link.appended.length,0);
const registry={articles:{'zh-academy-existing':{title:'Existing blog'}}};const oldArticles=registry.articles;
vm.runInNewContext(fs.readFileSync('assets/data/journal.js','utf8'),{URL,window:{LUXUREAT_ARTICLE_DATA:registry},document:{currentScript:{src:'https://luxureat.cn/assets/data/journal.js'}}});
assert.equal(registry.articles,oldArticles);assert.equal(registry.articles['zh-academy-existing'].title,'Existing blog');assert(registry.articles['zh-recipe-shrimp-tartare-truffle'].recipe);
const productContext={URL,window:{},document:{currentScript:{src:'https://luxureat.cn/assets/data/products.js'}}};vm.runInNewContext(fs.readFileSync('assets/data/products.js','utf8'),productContext);
for(const product of Object.values(productContext.window.LUXUREAT_PRODUCT_DATA.products).filter(x=>(x.categories||[x.category]).some(c=>['caviar','truffle'].includes(c)))) assert(product.cataloguePdf.endsWith('/documents/luxureat-brochure.pdf'));
console.log('Editorial link treatment preserves UI controls; recipe loading preserves blogs; caviar/truffle catalogues are configured.');

const journal=fs.readFileSync('assets/js/journal.js','utf8');
const topicBranch=journal.slice(journal.indexOf("      if (target.origin === location.origin && target.pathname === location.pathname && target.hash === '#tartare')"),journal.indexOf('      const recipeMatch'));
let closed=0,prevented=0,navigated='';
vm.runInNewContext('(function(){'+topicBranch+'})()', {target:new URL('https://luxureat.cn/blog/#tartare'),location:{origin:'https://luxureat.cn',pathname:'/blog/',assign:url=>navigated=url},event:{preventDefault:()=>prevented++},close:()=>closed++});
assert.equal(closed,1);assert.equal(prevented,1);assert.equal(navigated,'https://luxureat.cn/blog/#tartare');

const routing=core.slice(core.indexOf('const luxArticleReaderHref'),core.indexOf("document.addEventListener('click'",core.indexOf('const luxArticleReaderHref')));
const routes={URL,location:{href:'https://luxureat.cn/product/',origin:'https://luxureat.cn'}};
vm.createContext(routes);vm.runInContext(routing+'\nthis.readerHref=luxArticleReaderHref;',routes);
for(const [href,expected] of [['/blog/caviar-after-opening/','/blog/#reader-zh-academy-caviar-after-opening'],['/en/recipe/shrimp-tartare-truffle/','/en/recipe/#reader-en-recipe-shrimp-tartare-truffle'],['/news/tincaviar-original-tins/','/brand/#news-tincaviar-original-tins'],['/blog/tartare/','/blog/#tartare'],['https://example.com/blog/test/',null],['/product/beluga/',null]]) assert.equal(routes.readerHref(href),expected);

for (const [key, product] of Object.entries(productContext.window.LUXUREAT_PRODUCT_DATA.products)) {
  const prefix = key.startsWith('zh-') ? '' : '/en';
  const slugs = product.category === 'caviar' ? ['caviar-nutrition', 'caviar-omega-3'] : (product.categories || [product.category]).includes('truffle') ? ['truffle-italian-truffle-map'] : [];
  for (const slug of slugs) assert(product.relatedLinks.some(link => link.href === `${prefix}/blog/${slug}/`), `${key} is missing ${slug}`);
}
