import fs from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';
import {minify} from 'terser';

// Only drop selectors anchored to a different page. Shared dialogs, menus,
// readers and JS states remain available even if absent from the initial HTML.
const page = /^(?:academy|vision|about|certification|contact|cooperation|market-services|import-export|market-insights|gallery|recipe|product|brand|new|blog|journal)-page\b/;
const component = /^(?:gallery-|cert-|caviar-|about-(?:story|carousel|content|lightbox)|ms-|catalogue-|vision-|new-arrivals-|brand-news-|recent-events-|journal-season-|academy-|product-(?!wechat)|products-|recipe-|olive-recipe-|event-reader-|contact-|collab-|importer-|footprint-|channel-|exhibition-map|amap-|map-popover|partnership-case|blog-|collection-)/;
const archive = /^reader-(?:archive|related|layout|meta|aside|table|pagination)/;
function keepHomeSelector(selector) {
  const match = /^(?:(?:html[^ ]*|body)\s+)*(?:body)?\.lux-([\w-]+)/.exec(selector);
  return !match || ![page, component, archive].some(pattern => pattern.test(match[1]));
}

// The blog uses the entire reader, including controls and nested articles.
// Keep generic selectors and mixed lists, dropping only other page families.
function keepBlogSelector(selector) {
  const match = /^(?:(?:html[^ ]*|body)\s+)*(?:body)?\.lux-([\w-]+)/.exec(selector);
  if (!match || /^(?:academy-|blog-|journal-|reader-)/.test(match[1])) return true;
  return !page.test(match[1]) && !component.test(match[1]) && !match[1].startsWith('home-');
}

// Product lists can open the same galleries and readers as a permalink.
// Only discard other pages' sections, never a dialog, form or mixed rule.
// The template falls back to inner.css for custom blocks from these pages.
function keepProductListSelector(selector) {
  const match = /^(?:(?:html[^ ]*|body)\s+)*(?:body)?\.lux-([\w-]+)/.exec(selector);
  if (!match) return true;
  const name = match[1];
  if (/^(?:about-lightbox|academy-reader|gallery-(?:dialog|viewer))/.test(name)) return true;
  return !/^(?:about-|academy-|blog-|brand-promise-|gallery-|news-|new-|vision-|footprint-|channel-|collab-|importer-|market-|partnership-case|recent-events-|journal-season|olive-recipe-|topic-preview-)/.test(name)
    && !/^contact-(?:services|main|left|business|network|service-|b2b|choice|results)/.test(name)
    && !/^event-(?:copy|meta|frame|carousel|thumbnails|detail-link|card)/.test(name)
    && !/^recipe-(?:anchor|jump-nav|library|theme|topic)/.test(name);
}

function compact(root) {
  root.walkComments(c => {if (!c.text.startsWith('!')) c.remove();});
  root.walk(node => {
    node.raws.before = '';
    if (node.nodes) node.raws.after = '';
    if (node.type === 'decl') node.raws.between = ':';
    if (node.type === 'rule' || node.type === 'atrule') node.raws.between = '';
  });
  return root.toString();
}

function select(root, keep) {
  const copy = root.clone();
  copy.walkRules(rule => {
    if (rule.parent.type === 'atrule' && rule.parent.name.endsWith('keyframes')) return;
    if (!rule.selectors.some(keep)) rule.remove();
  });
  copy.walkAtRules(at => {if (at.nodes?.length === 0) at.remove();});
  return copy;
}

export async function buildHomeAssets(dir) {
  const read = file => fs.readFileSync(path.join(dir, file), 'utf8');
  const write = (file, content) => fs.writeFileSync(path.join(dir, file), content);
  const css = ['tailwind-home', 'home-watermarks-lock', 'newsletter', 'home-editorial', 'integration', 'buttons'];
  let full = '';
  for (const name of css) {
    const file = name === 'integration' ? 'integration.css' : 'assets/css/' + name + '.css';
    const original = read(file).replaceAll('url("../vendor/', 'url("assets/vendor/');
    const parsed = postcss.parse(original, {from:file});
    const home = name === 'integration' ? select(parsed, keepHomeSelector) : parsed;
    full += compact(home);
  }
  if (/<\/style|url\(["']?\.\.\//i.test(full)) throw Error('Invalid inline style or relative asset URL');
  write('home.css', full.replaceAll('url("assets/', 'url("__THEME__/assets/'));
  // Keep WordPress block styles between the base and integration layers.
  for (const [file, names] of [['blog-base.css', ['tailwind-site', 'newsletter']],
                               ['blog-reader.css', ['integration', 'buttons', 'reader-share', 'blog-welcome']]]) {
    const styles = names.map(name => {
      const source = name === 'integration' ? 'integration.css' : 'assets/css/' + name + '.css';
      const root = postcss.parse(read(source), {from:source});
      return compact(name === 'integration' ? select(root, keepBlogSelector) : root);
    }).join('');
    if (/<\/style|url\(["']?\.\.\//i.test(styles)) throw Error('Invalid blog style or relative asset URL');
    write(file, styles.replaceAll('url("assets/', 'url("__THEME__/assets/'));
  }

  // Run the same link decorator while parsing the blog, before delayed
  // scripts could rewrap the centered hero. Keep navigation deferred.
  const links = read('assets/js/content-links.js');
  const end = links.indexOf('\nstyleLuxEditorialLinks();');
  if (end < 0) throw Error('Missing editorial link initializer');
  const hero = await minify(`(() => {
    ${links.slice(0, end)}
    const root = document.querySelector('.lux-academy-page .lux-page-hero-content');
    if (root) styleLuxEditorialLinks(root);
  })();`, {format: {inline_script: true}});
  write('blog-hero-links.js', hero.code);

  // Inner pages share the full reader, gallery and product dialogs. Only
  // omit rules entirely anchored to the home or certification components.
  const interior = select(postcss.parse(read('integration.css')), selector =>
    !/^(?:(?:html[^ ]*|body)\s+)*(?:body)?\.lux-(?:home-|cert-(?!award-dialog))/.test(selector));
  write('inner.css', compact(interior));
  write('product-list.css', compact(select(interior, keepProductListSelector)));
  for (const file of ['product-list.css', 'inner.css', 'integration.css', 'assets/css/market-services.css', 'assets/css/import-export-catalogues.css']) {
    const styles = read(file);
    if (/<\/style|@import/i.test(styles)) throw Error('Invalid inline sheet: ' + file);
    for (const match of styles.matchAll(/url\(([^)]*)\)/gi)) {
      if (!/^(?:["']?data:|"assets\/|"\.\.\/(?:fonts|media)\/)/i.test(match[1])) throw Error('Unhandled inline URL in ' + file);
    }
  }

  // Keep every selector and its position for the complete fallback layer.
  // Local templates insert the small standalone sheets in their original order.
  for (const name of ['integration', 'tailwind-site', 'newsletter', 'buttons', 'reader-share',
                      'product-compare', 'gallery-viewer', 'rituals', 'journal', 'certification', 'new-arrivals', 'our-vision']) {
    const file = name === 'integration' ? 'integration.css' : 'assets/css/' + name + '.css';
    const styles = compact(postcss.parse(read(file), {from:file}));
    if (name !== 'integration' && /<\/style|@import|url\s*\(\s*(?!data:)/i.test(styles)) {
      throw Error('Inline sheet cannot depend on relative URLs or external CSS: ' + file);
    }
    write(file, styles);
  }

  // Classic scripts share globals and use currentScript for dynamic imports.
  // Compact local variables only, without reordering or combining scripts.
  for (const name of ['core', 'journal', 'products', 'academy', 'gallery', 'reader-share',
                      'product-compare', 'content-links', 'home-interactions', 'search', 'chat', 'welcome', 'product-first-view', 'image-fallback']) {
    const file = 'assets/js/' + name + '.js';
    const output = await minify(read(file), {compress:false, mangle:{toplevel:false}, format:{comments:'some'}});
    write(file, output.code);
  }

  // The guide lives in a shadow root. Ship its styles with the deferred
  // script so the first tap doesn't depend on a second round trip.
  const guide = 'assets/js/purchase-guide.js';
  const sheet = compact(postcss.parse(read('assets/css/purchase-guide.css')));
  const bundle = await minify(read(guide), {compress:{global_defs:{__LUXUREAT_GUIDE_CSS__:sheet}}});
  write(guide, bundle.code);
}
