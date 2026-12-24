import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root = path.resolve(process.argv[2] || '.deploy','luxureat-static');
const walk = directory => fs.readdirSync(directory,{withFileTypes:true}).flatMap(item=>item.isDirectory()?walk(path.join(directory,item.name)):[path.join(directory,item.name)]);
const files=walk(root);
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
assert(!files.some(file=>/\/assets\/(?:data|documents)\//.test(file)), 'No bundled content catalogs or business documents.');
assert(files.filter(file=>/\/assets\/media\//.test(file)).every(file=>file.endsWith('.svg')), 'Only fixed UI vectors may remain under theme media.');
assert(!files.some(file=>/(?:seed|presentation-manifest|content-preparation|editorial-data|catalog-manifest)/.test(file)), 'Migration payloads have retired from the production package.');
for(const file of files.filter(file=>/\/pages\/.*\.php$/.test(file))){
 const text=fs.readFileSync(file,'utf8');const body=text.match(/<!-- lux:header:end -->([\s\S]*?)<!-- lux:footer:start -->/);
 assert(body&&body[1].trim()==='',`Managed page has no source body: ${file}`);
}
assert.equal(files.filter(file=>/\/pages\/.*\.php$/.test(file)).length,30);
assert.equal(files.filter(file=>/\/layouts\/.*\.php$/.test(file)).length,10);
const versions = read('asset-versions.php');
for (const name of ['integration.css','assets/css/buttons.css','assets/fonts/chinese/fonts.css','assets/fonts/chinese/product-heading.woff2', 'assets/fonts/LuxText-Regular.woff2', 'assets/fonts/LuxDisplay-Regular.woff2']) {
 const hash = createHash('sha256').update(fs.readFileSync(path.join(root, name))).digest('hex').slice(0,12);
 assert(versions.includes("'" + name + "' => '" + hash + "'"), name + ' version must match final bytes');
}
const scripts = [...versions.matchAll(/'assets\/js\/[^']+\.js' => '([a-f0-9]+)'/g)];
assert(scripts.length > 5 && new Set(scripts.map(m => m[1])).size === 1, 'Deferred scripts must inherit the same bundle version.');
const guide = read('assets/js/purchase-guide.js');
assert(guide.includes('.photo-pan img{') && guide.includes('KingHwa Guide') &&
  !guide.includes('__LUXUREAT_GUIDE_CSS__') && !guide.includes('createElement("link")'),
  'The deferred guide must include its shadow styles without waiting for another stylesheet.');
const functions=read('functions.php');
assert(functions.includes('luxureat_static_seo_catalog(false)')&&functions.includes("'layouts/'"),'Article routes derive from current native identities.');
assert(functions.includes('JSON_HEX_TAG'),'Native JSON-LD remains safe inside script tags.');
assert(!functions.includes('assets/data/'),'There is no source content-data URL fallback.');
for(const file of files.filter(file=>file.endsWith('.php')))assert(!/assets\/media\/[^'"\s<>]+\.(?:webp|png|jpe?g|avif|mp4|m4v)/i.test(fs.readFileSync(file,'utf8')),`No PHP business-media source fallback: ${file}`);
for(const name of ['content-runtime.php','native-seo.php','root-metadata.php','legacy-media.php','native-links.php'])assert(fs.existsSync(path.join(root,name)),name+' is required');
assert(fs.statSync(path.join(path.dirname(root),'luxureat-static-theme.zip')).size>0,'Theme archive exists');
console.log(`PASS native visual theme: 30 empty page shells, 10 reusable reader layouts, native routes/SEO/media, no bundled content/media migration payloads (${files.length} files).`);
assert(functions.includes('data-lux-home-styles') && !functions.includes('/home-first.css'), 'Keep the homepage cascade together.');
const full = read('home.css');
for (const selector of ['.lux-welcome-card', '.lux-home-hero', '.lux-menu', '.lux-cookie-banner', '.lux-home-inline-newsletter', '.lux-home-exhibitions']) {
  assert(full.includes(selector), 'Missing initial style ' + selector);
}
assert(full.includes('.lux-reader') && full.includes('.lux-footer'), 'Interactive and footer styles must survive the homepage build.');
assert(!full.includes('.lux-academy-page .lux-academy-sidebar'), 'Separate non-home components from the homepage.');
for (const selector of ['.lux-product-catalog:not(.is-list){', '.lux-recipe-theme{', '.lux-reader-archive-grid{']) {
  assert(!full.includes(selector), 'Non-home component in initial cascade: ' + selector);
}
for (const selector of ['.lux-event-frame', '.lux-partnership-lightbox', '.lux-about-program-media', '.lux-search', '.lux-footer-modal']) {
  assert(full.includes(selector), 'Missing shared component: ' + selector);
}
assert(read('.htaccess').includes('Cache-Control') && !read('.htaccess').includes('html|php'), 'Only cache theme assets.');
console.log('PASS first viewport styles, shared interactions and static cache bundle.');

const heroLinks = read('blog-hero-links.js');
assert(heroLinks.includes('.lux-page-hero-content') && heroLinks.includes('lux-content-link-arrow'));
assert(!/<\/script|MutationObserver|luxArticleReaderHref/i.test(heroLinks) && heroLinks.length < 2600);
const blogBase = read('blog-base.css');
const blogReader = read('blog-reader.css');
for (const size of ['--lux-dialog-width', '--lux-mobile-dialog-height']) {
  assert(guide.includes('var(' + size), 'Missing shared guide dimension ' + size);
  for (const sheet of [full, blogReader, read('integration.css')]) {
    assert(sheet.includes(size + ':') && sheet.includes('var(' + size), 'Missing welcome dimension ' + size);
  }
}
for (const selector of ['.lux-welcome-card', '.lux-academy-page', '.lux-academy-card', '.lux-reader-copy', '.lux-reader-related-grid', '.lux-reader-related-media', '.lux-search', '.lux-footer']) {
  assert(blogReader.includes(selector), 'Missing blog listing or dialog style ' + selector);
}
for (const sheet of [full, blogReader]) {
  assert(sheet.includes('dialog.lux-welcome[data-at-top]') && sheet.includes('#purchase-tab[data-auto-at-top]'),
    'Keep below-fold sections deferred through the automatic guide handoff.');
}
assert(blogReader.includes('.lux-page-top-hero ~ .lux-academy-shell'), 'Only defer sections below a full-height hero during the initial modal.');
assert(!blogReader.includes('.lux-home-hero{') && !blogReader.includes('.lux-product-catalog:not(.is-list){'));
assert(blogBase.length > 0 && blogBase.length + blogReader.length < 280000, 'Bound the blog CSS payload');
for (const lang of ['en', 'zh']) {
  const page = read('pages/' + lang + '/blog.php');
  assert(page.indexOf('data-lux-blog-links') > page.indexOf('<!-- lux:footer:start -->') && page.includes('/blog-hero-links.js'));
  assert(page.includes('luxureat_prepare_blog_styles()') && page.includes("luxureat_blog_styles('base')"));
  assert(!read('layouts/' + lang + '/blog.php').includes('luxureat_prepare_blog_styles()'));
}
console.log('PASS blog listing styles and reader isolation.');

// The two listing bundles and the two specialized English font sets keep
// their individual delivery paths. Verify all other pages and native readers.
for (const file of files.filter(file=>/\/(?:pages|layouts)\/.*\.php$/.test(file))) {
  const page = fs.readFileSync(file, 'utf8');
  if (file.includes('/en/')) {
    if (!/\/pages\/en\/(?:index|china-market-insights)\.php$/.test(file)) {
      assert(page.includes('luxureat_english_font_head()'), file);
    }
    assert(page.includes('luxureat_early_page_assets(') && !page.includes('MaterialSymbolsOutlined-subset.ttf?v='), file);
  }
  if (/\/pages\/(?:zh|en)\/(?:index|blog)\.php$/.test(file)) continue;
  for (const name of ['tailwind-site', 'newsletter']) {
    assert(page.includes("luxureat_inline_style('" + name + "')") && !page.includes('/' + name + '.css?'), file);
  }
}
for (const name of ['reader-share', 'product-compare']) {
  assert(read('assets/js/' + name + '.js').includes('data-lux-sheet'), 'Recognize already inlined controls: ' + name);
}
assert(!/<\/script/i.test(read('assets/js/entry-prefetch.js')) && !/<\/script/i.test(read('assets/js/welcome.js')));
console.log('PASS bilingual first-view styles, script helpers and shared controls.');

const inner = read('inner.css');
for (const selector of ['.lux-welcome-card', '.lux-product-gallery', '.lux-reader-body', '.lux-search',
                         '.lux-gallery-page', '.lux-reader-copy', '.lux-footer', '.lux-cert-award-dialog']) {
  assert(inner.includes(selector), 'Missing inner layout or dialog: ' + selector);
}
assert(inner.length < 315000 && !inner.includes('.lux-home-hero{'), 'Keep the inner cascade bounded.');
console.log('PASS inline inner cascade and shared dialog coverage.');
