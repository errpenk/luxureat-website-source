const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('theme/assets/js/products.js','utf8');
const block=source.slice(source.indexOf("    template.content.querySelectorAll('img')"),source.indexOf('    window.luxTrack?.("view_item"'));
const image=(src,thumb=false)=>({srcset:'',loading:thumb?'lazy':'eager',getAttribute:name=>name==='src'?src:null,closest:()=>thumb?{}:null,setAttribute(name,value){this[name]=value;}});
const main=image('https://example.test/current.webp');
const thumb=image('https://example.test/current.webp',true);
const authored=image('https://example.test/current.webp');authored.srcset='authored.webp 600w';
const unknown=image('https://example.test/new-unresolved.webp');
const images=[main,thumb,authored,unknown];
let inserted=false;
const poster={dataset:{},getAttribute:name=>name==='poster'?'https://example.test/current.webp':null,setAttribute(name,value){this[name]=value;},removeAttribute(name){assert.equal(name,'poster');this.removed=true;}};
const content={querySelectorAll:selector=>{assert.equal(inserted,false);return selector==='img'?images:[poster];}};
vm.runInNewContext(block,{Event,window:{dispatchEvent(event){assert(inserted);assert.equal(event.type,'lux:product-rendered');}},template:{content},product:{responsiveImages:{'https://example.test/current.webp':{width:1200,height:800,srcset:'phone.webp 300w, current.webp 1200w'}}},body:{replaceChildren(value){assert.equal(value,content);assert.equal(main.srcset,'phone.webp 300w, current.webp 1200w');inserted=true;}}});
assert(inserted);assert.equal(thumb.sizes,'90px');assert.equal(main.width,1200);assert(main.sizes.includes('calc(100vw - 56px)'));assert.equal(authored.srcset,'authored.webp 600w');assert.equal(unknown.srcset,'');
console.log('PASS dialog receives current WP candidates before insertion; thumbnail widths, authored sources and unresolved images preserved.');

assert(poster.removed);assert.equal(poster.dataset.luxPoster,'https://example.test/current.webp');assert(poster.dataset.luxPosterSrcset.includes('phone.webp'));

const grid={innerHTML:''};
const catalog={products:{'en-fixture':{id:'fixture',title:'Current product',desc:'Summary',unit:'100 g',category:'truffle',thumbnail:'https://example.test/phone.webp',imageSrcset:'https://example.test/phone.webp 300w, https://example.test/full.webp 1200w'}}};
vm.runInNewContext(source.slice(0,source.indexOf('function syncLuxProductBindings()'))+';renderLuxProductCatalog();',{
  URL,Event,window:{LUXUREAT_PRODUCT_DATA:catalog,luxImageSource:src=>src,dispatchEvent:event=>assert.equal(event.type,'lux:product-rendered')},location:{pathname:'/en/product/',href:'https://example.test/en/product/'},document:{documentElement:{lang:'en'},querySelector:selector=>selector === '[data-caviar-grid]' ? grid : null}
});
assert(grid.innerHTML.includes('srcset="https://example.test/phone.webp 300w, https://example.test/full.webp 1200w"'));
assert(grid.innerHTML.includes('data-buy-soon') && grid.innerHTML.includes('Buy Now'));
assert(grid.innerHTML.includes('sizes="auto,'));assert(grid.innerHTML.includes('data-product-open="en-fixture"'));
console.log('PASS product catalog candidates are present at insertion, retaining current product fields and detail controls.');

assert.equal(poster.width,1200);assert.equal(poster.height,800);

const categoryGrid={innerHTML:''};
const grouped={products:{...catalog.products,'en-other':{id:'other',title:'Unrelated',category:'other'}}};
grouped.products['en-fixture'].categories=['truffle','olive-oil'];
vm.runInNewContext(source.slice(0,source.indexOf('function syncLuxProductBindings()'))+';renderLuxProductCatalog();',{
  URL,Event,window:{LUXUREAT_PRODUCT_DATA:grouped,luxImageSource:src=>src,dispatchEvent(){}},
  location:{pathname:'/en/olive-oil/',href:'https://example.test/en/olive-oil/'},
  document:{documentElement:{lang:'en'},querySelector:selector=>selector==='[data-caviar-grid]'?categoryGrid:
    selector.startsWith('a[data-product-category]')?{dataset:{productCategory:'olive-oil'}}:null}
});
assert(categoryGrid.innerHTML.includes('href="/en/product/fixture/"'));
assert(!categoryGrid.innerHTML.includes('Unrelated'));
console.log('PASS category cards keep product permalinks and respect secondary memberships.');
