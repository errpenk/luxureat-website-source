import fs from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';
import {minify} from 'terser';

// Only drop selectors anchored to a different page. Shared dialogs, menus,
// readers and JS states remain available even if absent from the initial HTML.
const elsewhere = /^(?:(?:html[^ ]*|body)\s+)*(?:body)?\.lux-(?:(?:academy|vision|about|certification|contact|cooperation|market-services|import-export|market-insights|gallery|recipe|product|brand|new|blog|journal)-page\b|(?:gallery-|cert-|caviar-|about-story|about-carousel|about-content|recipe-library-|ms-|catalogue-|vision-|new-arrivals-|brand-news-|recent-events-|journal-season-|academy-sidebar|product-compare-))/;
const firstScreen = /^(?:button|label|input|img|select|textarea|a|p)\b|\.lux-visually-hidden|\.lux-(?:welcome|header|menu|nav|actions|action-|brand\b|icon-action|lang|hero-|home-(?:hero|exhibition)|cookie|global-search-trigger|lucide|with-icon)|\.zh-display-title|\.material-symbols|:root|^html\[lang|^body\b|^html\b/;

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
  let first = '', full = '';
  for (const name of css) {
    const file = name === 'integration' ? 'integration.css' : 'assets/css/' + name + '.css';
    const original = read(file).replaceAll('url("../vendor/', 'url("assets/vendor/');
    const parsed = postcss.parse(original, {from:file});
    const home = name === 'integration' ? select(parsed, s => !elsewhere.test(s)) : parsed;
    const early = ['integration','home-editorial'].includes(name)
      ? select(home, s => firstScreen.test(s) && !elsewhere.test(s)) : home.clone();
    first += compact(early);
    full += compact(home);
  }
  if (/<\/style|url\(["']?\.\.\//i.test(first)) throw Error('Invalid inline style or relative asset URL');
  write('home.css', full);
  write('home-first.css', first.replaceAll('url("assets/', 'url("__THEME__/assets/'));
  // Keep the global names shared by classic scripts in other bundles.
  const core = 'assets/js/core.js';
  const output = await minify(read(core), {compress:false, mangle:false, format:{comments:'some'}});
  write(core, output.code);
}
