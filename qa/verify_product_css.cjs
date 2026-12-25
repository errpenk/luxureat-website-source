const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const postcss = require('postcss');
const {gzipSync} = require('node:zlib');

const dir = process.argv[2] || path.join(__dirname, '../.deploy/luxureat-static');
const read = file => fs.readFileSync(path.join(dir, file), 'utf8');
const inner = read('inner.css'), product = read('product-list.css');
const original = postcss.parse(inner), kept = [];
postcss.parse(product).walkRules(rule => kept.push(rule.toString()));

// Reconstruct the subset by deleting complete rules in source order. The
// final byte comparison also covers media queries, font faces and URLs.
const otherPage = /^(?:(?:html[^ ]*|body)\s+)*(?:body)?\.lux-(?:about|academy|blog|brand|channel|collab|contact|event|footprint|gallery|importer|journal|market|new|news|olive|partnership|recipe|recent|topic|vision)-/;
const shared = /^(?:(?:html[^ ]*|body)\s+)*(?:body)?\.lux-(?:about-lightbox|academy-reader|gallery-(?:viewer|dialog)|partnership-lightbox|brand-news-|event-(?:reader|gallery)|contact-form|recipe-(?:product-link|reader))/;
const unexpected = [];
let next = 0;
original.walkRules(rule => {
  if (rule.toString() === kept[next]) { next++; return; }
  if (!rule.selectors.every(selector => otherPage.test(selector) && !shared.test(selector))) unexpected.push(rule.selector);
  rule.remove();
});
original.walkAtRules(at => { if (at.nodes?.length === 0) at.remove(); });
assert.deepEqual(unexpected, [], 'Unexpected deletions from product list');
assert.equal(next, kept.length);
assert(original.toString() === product, 'Retain the original cascade and asset paths');
assert(gzipSync(product).length < gzipSync(inner).length * .85, 'Keep a meaningful transfer saving');
assert(!/<\/style|@import|url\((?!data:|"data:|"assets\/)/i.test(product), 'Unsafe or unresolved inline URL');
for (const selector of ['.lux-caviar-search', '.lux-product-gallery', '.lux-product-image-lightbox',
  '.lux-recipe-product-link', '.lux-reader-body', '.lux-gallery-dialog', '.lux-cert-award-dialog',
  '.lux-product-wechat', '.lux-search', '.lux-nav-flyout', '.lux-footer', '.lux-welcome-card']) {
  assert(product.includes(selector), 'Missing product or shared UI: ' + selector);
}
assert(read('assets/css/product-compare.css').includes('.lux-compare-toggle'));
assert(read('assets/css/reader-share.css').includes('.lux-reader-share'));
console.log('PASS product-list styles, shared controls, reader dialogs, cascade and asset paths.');
