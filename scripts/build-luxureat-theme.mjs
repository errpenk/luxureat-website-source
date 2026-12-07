import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import process from 'node:process';
import sharp from 'sharp';
import vm from 'node:vm';
import { contentSeed } from './content-seed.mjs';
import { pages, scripts } from '../site.config.mjs';

const sourceDir = path.resolve(process.argv[2] || process.cwd());
const outputRoot = path.resolve(process.argv[3] || process.cwd());
const themeDir = path.join(outputRoot, 'luxureat-static');
const zipFile = path.join(outputRoot, 'luxureat-static-theme.zip');
const leafletDistDir = path.join(sourceDir, 'node_modules', 'leaflet', 'dist');
const buildIdentifier = String(process.env.GITHUB_SHA || 'local').replace(/[^a-f0-9]/gi, '').slice(0, 40) || 'local';
const seoTitles = JSON.parse(fs.readFileSync(path.join(sourceDir, 'scripts/seo-titles.json'), 'utf8'));
const seoTitle = (title, route) => `${seoTitles[route] || title} | LuxurEat${/(^|\/)news\//.test(route) ? '（露意膳）' : ''}`;

const pageInputs = pages.map(({ lang, slug, file }) => [lang, slug, file]);

function loadAcademyArticles() {
  const context = {
    URL,
    location: { href: `file://${path.join(sourceDir, 'en/blog.html')}` },
    document: { currentScript: { src: `file://${path.join(sourceDir, 'assets/data/academy.js')}` } },
    window: { LUXUREAT_ARTICLE_DATA: { articles: {} } },
  };
  vm.createContext(context);
  for (const file of ['assets/data/academy.js', 'assets/data/academy-columns.js']) {
    vm.runInContext(fs.readFileSync(path.join(sourceDir, file), 'utf8'), context, { filename: file });
  }
  return context.window.LUXUREAT_ACADEMY_DATA;
}

const academyInputs = loadAcademyArticles();
const articleInputs = Object.values(academyInputs.articles);
const articleRoute = (article) => `${article.lang === 'zh' ? '' : 'en/'}blog/${article.slug}`;

function loadData(file, key) {
  const context = {
    URL,
    location: { href: `file://${path.join(sourceDir, 'zh/index.html')}` },
    document: { currentScript: { src: `file://${path.join(sourceDir, file)}` } },
    window: {},
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(sourceDir, file), 'utf8'), context, { filename: file });
  return context.window[key];
}

const productInputs = Object.entries(loadData('assets/data/products.js', 'LUXUREAT_PRODUCT_DATA').products).map(([key, product]) => ({
  ...product,
  lang: key.startsWith('zh-') ? 'zh' : 'en',
}));
const eventInputs = loadData('assets/data/events.js', 'LUXUREAT_EVENT_DATA').events.flatMap((event) => ['zh', 'en'].map((lang) => ({
  ...event,
  lang,
  copy: event[lang],
})));
const journalInputs = loadData('assets/data/journal.js', 'LUXUREAT_ARTICLE_DATA').articles;
const recipeInputs = Object.entries(journalInputs)
  .filter(([, article]) => article.type === 'recipe' && article.recipe)
  .map(([id, article]) => ({ ...article, id, slug: id.replace(/^(?:zh|en)-recipe-/, '') }));
const brandNewsInputs = loadData('assets/data/brand-news.js', 'LUXUREAT_BRAND_NEWS').flatMap((item) => ['zh', 'en'].map((lang) => ({
  ...item,
  lang,
  article: item[lang],
})));
const productRoute = (product) => `${product.lang === 'zh' ? '' : 'en/'}product/${product.id}`;
const recipeRoute = (recipe) => `${recipe.lang === 'zh' ? '' : 'en/'}recipe/${recipe.slug}`;
const brandNewsRoute = (item) => `${item.lang === 'zh' ? '' : 'en/'}news/${item.id}`;

function ensureSource() {
  const requiredFiles = ['README.md', '.htaccess', 'integration.css', 'robots.txt', 'llms.txt', '.well-known/ard.json', 'google053137c136af2773.html', 'sogousiteverification.txt', 'tools/generate-sitemap.mjs', 'assets/media/brand/luxureat-logo.png', 'assets/media/brand/wechat-qr.webp', ...new Set(Object.values(scripts).map(({ src }) => src))];
  for (const file of requiredFiles) {
    if (!fs.existsSync(path.join(sourceDir, file))) {
      throw new Error(`Missing source file: ${path.join(sourceDir, file)}`);
    }
  }
  for (const file of ['leaflet.css', 'leaflet.js']) {
    if (!fs.existsSync(path.join(leafletDistDir, file))) {
      throw new Error(`Missing Leaflet dependency file: ${path.join(leafletDistDir, file)}`);
    }
  }
  for (const [, , htmlFile] of pageInputs) {
    if (!fs.existsSync(path.join(sourceDir, htmlFile))) {
      throw new Error(`Missing source page: ${path.join(sourceDir, htmlFile)}`);
    }
  }
}

function mkdirp(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function write(file, contents) {
  mkdirp(path.dirname(file));
  fs.writeFileSync(file, contents);
}

function copyDir(src, dest) {
  mkdirp(dest);
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === '.DS_Store') continue;
    const sourcePath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(sourcePath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(sourcePath, destPath);
    }
  }
}

function routeKey(lang, slug) {
  return slug === 'index' ? lang : `${lang}/${slug}`;
}

function escapePhpString(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function phpRouteUrl(lang, slug, suffix = '') {
  return `<?php echo esc_url(luxureat_static_url('${routeKey(lang, slug)}', '${escapePhpString(suffix)}')); ?>`;
}

function phpThemeAsset(assetPath) {
  return `<?php echo esc_url(get_template_directory_uri() . '/assets/${escapePhpString(assetPath)}'); ?>`;
}

function hasUrlScheme(href) {
  return /^[A-Za-z][A-Za-z0-9+.-]*:/.test(href.trimStart());
}

function attrIncludes(tag, attr, value) {
  const marker = `${attr}=`;
  let offset = 0;
  while (offset < tag.length) {
    const index = tag.indexOf(marker, offset);
    if (index === -1) return false;
    const quote = tag[index + marker.length];
    if (quote !== '"' && quote !== "'") {
      offset = index + marker.length;
      continue;
    }
    const start = index + marker.length + 1;
    const end = tag.indexOf(quote, start);
    if (end === -1) return false;
    if (tag.slice(start, end).startsWith(value)) return true;
    offset = end + 1;
  }
  return false;
}

function stripTagByAttr(html, tagName, attr, value) {
  let output = '';
  let offset = 0;
  const lower = html.toLowerCase();
  const openNeedle = `<${tagName}`;
  const closeNeedle = `</${tagName}>`;

  while (offset < html.length) {
    const start = lower.indexOf(openNeedle, offset);
    if (start === -1) break;
    const openEnd = html.indexOf('>', start);
    if (openEnd === -1) break;
    const tag = html.slice(start, openEnd + 1);
    const end = tagName === 'script'
      ? lower.indexOf(closeNeedle, openEnd + 1)
      : openEnd;
    if (end === -1) break;
    const tagEnd = tagName === 'script' ? end + closeNeedle.length : end + 1;
    if (attrIncludes(tag, attr, value)) {
      output += html.slice(offset, start);
      offset = tagEnd;
    } else {
      output += html.slice(offset, tagEnd);
      offset = tagEnd;
    }
  }

  return output + html.slice(offset);
}

function stripKnownLocalIncludes(html) {
  return [
    ['link', 'href', '../integration.css'],
    ...Object.values(scripts).map(({ src }) => ['script', 'src', `../${src}`]),
  ].reduce((source, args) => stripTagByAttr(source, ...args), html);
}

function rewriteHref(href, currentLang) {
  const trimmedHref = href.trimStart();

  if (
    trimmedHref.startsWith('#') ||
    trimmedHref.startsWith('//') ||
    hasUrlScheme(trimmedHref) ||
    href.includes('<?php')
  ) {
    return href;
  }

  const sibling = href.match(/^([A-Za-z0-9-]+|index)\.html([?#].*)?$/);
  if (sibling) {
    return phpRouteUrl(currentLang, sibling[1], sibling[2] || '');
  }

  const crossLang = href.match(/^\.\.\/(zh|en)\/([A-Za-z0-9-]+|index)\.html([?#].*)?$/);
  if (crossLang) {
    return phpRouteUrl(crossLang[1], crossLang[2], crossLang[3] || '');
  }

  return href;
}

function convertHtmlSource(html, lang) {
  html = stripKnownLocalIncludes(html);
  const sharedSlot = (role) => `<?php echo luxureat_shared_html('${role}', '${lang}'); ?>`;
  html = html.replace(/(<a class="lux-brand"[^>]*>)<img[^>]+>(<\/a>)/, (_all, start, end) => start + sharedSlot('header-logo') + end);
  html = html.replace(/(<link rel="icon" type="image\/png" href=")\.\.\/assets\/media\/brand\/luxureat-logo.png(">)/, (_all, start, end) => start + `<?php echo esc_url(luxureat_shared_logo_url('${lang}')); ?>` + end);
  html = html.replace(/(<!-- lux:footer:start -->\s*)<section class="lux-newsletter"[\s\S]*?<\/section>/, (_all, prefix) => prefix + sharedSlot('newsletter'));
  html = html.replace(/<footer class="lux-footer">[\s\S]*?<\/footer>/, (footer) => {
    for (const [role, pattern] of [
    ['footer-brand', /<div class="lux-footer-brand-main">[\s\S]*?<\/div>/],
    ['footer-social', /<div class="lux-footer-social">[\s\S]*?<\/div>/],
    ['footer-contact', /<div><a href="mailto:[\s\S]*?<\/div>/],
    ['footer-bottom', /<div class="lux-footer-bottom">[\s\S]*?<\/div>/],
    ]) footer = footer.replace(pattern, () => sharedSlot(role));
    return footer;
  });
  html = html.replace(/<title>([^<]*)<\/title>/i, (_tag, title) => `<title><?php echo esc_html(luxureat_static_seo_value('title')); ?></title>`);
  html = html.replace(/<meta name="description" content="([^"]*)">/i, (_tag, description) => `<meta name="description" content="<?php echo esc_attr(luxureat_static_seo_value('description')); ?>">`);
  html = html.replace(/<meta\b(?=[^>]*\bname=["']robots["'])[^>]*>\s*/gi, '');
  html = html.replace(/(<figure class="lux-reader-cover"><img\b[^>]*\bsizes=)"[^"]*"/g, '$1"(max-width: 708px) calc(100vw - 28px), (max-width: 840px) 680px, (max-width: 1220px) calc(42.5vw - 34px), 485px"');
  html = html.replace(/<img\b[^>]*>/g, (tag) => /\bloading="lazy"/.test(tag)
    ? tag.replace(/\bsizes="(?!auto)([^"]*)"/, 'sizes="auto, $1"') : tag);

  html = html.replace(/\bsrcset=(["'])([^"']+)\1/g, (_match, quote, value) => {
    return `srcset=${quote}${value.replace(/\.\.\/assets\/([^\s,]+)/g, (_asset, assetPath) => phpThemeAsset(assetPath))}${quote}`;
  });
  html = html.replace(/\b(src|href|poster|data-lux-bg|data-lux-src)=(["'])\.\.\/assets\/([^"']+)\2/g, (_match, attr, quote, assetPath) => {
    return `${attr}=${quote}${phpThemeAsset(assetPath)}${quote}`;
  });
  html = html.replace(/url\((['"]?)\.\.\/assets\/([^'")]+)\1\)/g, (_match, quote, assetPath) => {
    return `url(${quote}${phpThemeAsset(assetPath)}${quote})`;
  });
  html = html.replace(/url\(&quot;\.\.\/assets\/([^&]+)&quot;\)/g, (_match, assetPath) => {
    return `url(&quot;${phpThemeAsset(assetPath)}&quot;)`;
  });
  html = html.replace(/(["'])\.\.\/assets\/([^"']+)\1/g, (_match, quote, assetPath) => {
    return `${quote}${phpThemeAsset(assetPath)}${quote}`;
  });
  html = html.replace(/\.\.\/assets\/([^"'\s,)]+)/g, (_match, assetPath) => phpThemeAsset(assetPath));

  html = html.replace(/\bhref=(["'])([^"']+)\1/g, (match, quote, href) => {
    const nextHref = rewriteHref(href, lang);
    return nextHref === href ? match : `href=${quote}${nextHref}${quote}`;
  });

  html = html.replace(/<\/head>/i, "<?php wp_head(); ?>\n</head>");
  html = html.replace(/<\/body>/i, "<?php wp_footer(); ?>\n</body>");

  return html;
}

function convertHtml(file, lang) {
  let html = convertHtmlSource(fs.readFileSync(path.join(sourceDir, file), 'utf8'), lang);
  if (lang === 'zh' && path.basename(file) === 'index.html') {
    html = html.replace('<!-- lux:scripts:start -->', '<?php if(class_exists("baiduseo_seo")){echo baiduseo_seo::baiduseo_friends_hh("681729343d0d5902cf9f70b4bc97feef");}?>\n<!-- lux:scripts:start -->');
  }
  if (lang === 'en' && path.basename(file) === 'import-export-services.html') {
    html = html.replace(/<summary>(.*?)<\/summary>/g, '<summary><h3>$1</h3></summary>');
  }
  const detailIndexes = {
    'blog.html': [articleInputs, 'data-academy-list', articleRoute, (item) => item.title],
    'product.html': [productInputs, 'data-caviar-grid', productRoute, (item) => item.title],
    'recipe.html': [recipeInputs, 'data-recipe-library-app', recipeRoute, (item) => item.title],
    'brand.html': [brandNewsInputs, 'data-news-center', brandNewsRoute, (item) => item.article.title],
  };
  const detailIndex = detailIndexes[path.basename(file)];
  if (detailIndex) {
    const [items, mount, routeFor, titleFor] = detailIndex;
    const withHeading = lang === 'en' && ['blog.html', 'product.html'].includes(path.basename(file));
    const links = items.filter((item) => item.lang === lang).map((item) => {
      const link = `<a href="<?php echo esc_url(luxureat_static_url('${routeFor(item)}')); ?>">${escapeHtml(titleFor(item))}</a>`;
      return `<li>${withHeading ? `<h3>${link}</h3>` : link}</li>`;
    }).join('');
    const pattern = new RegExp(`(<(?:div|section)\\b[^>]*\\b${mount}\\b[^>]*>)(</(?:div|section)>)`);
    if (!pattern.test(html)) throw new Error(`Missing ${mount} in ${file}`);
    html = html.replace(pattern, `$1<nav class="lux-static-detail-links" aria-label="${lang === 'zh' ? '全部内容' : 'All content'}"><ul>${links}</ul></nav>$2`);
  }
  return html;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function articleAsset(value) {
  const source = decodeURIComponent(String(value || ''));
  const marker = source.indexOf('/assets/');
  return marker < 0 ? source : `../assets/${source.slice(marker + 8)}`;
}

async function buildArticleImageDimensions() {
  const sources = new Set(articleInputs.flatMap((article) => [
    article.image,
    ...(article.sectionMedia || []).flat().map((item) => item.src),
  ]).concat(
    productInputs.map((product) => product.image),
    eventInputs.map((event) => event.previewImage || event.image),
    recipeInputs.map((recipe) => recipe.image),
    brandNewsInputs.flatMap((item) => [
      item.cardImage,
      item.videoPoster,
      ...(item.article.sections || []).flatMap(([, , media = []]) => media.filter((entry) => entry.type === 'image').map((entry) => entry.src)),
    ]),
  ).filter(Boolean).map(articleAsset));
  const entries = await Promise.all([...sources].map(async (source) => {
    const file = path.join(sourceDir, source.replace(/^\.\.\//, ''));
    if (!fs.existsSync(file)) return [source, ''];
    const { width, height } = await sharp(file).metadata();
    let attributes = width && height ? ` width="${width}" height="${height}"` : '';
    const mobile = ['-mobile.webp', '-720.webp'].map((suffix) => source.replace(/\.(?:webp|png|jpe?g)$/i, suffix))
      .find((candidate) => candidate !== source && fs.existsSync(path.join(sourceDir, candidate.replace(/^\.\.\//, ''))));
    if (mobile) {
      const { width: mobileWidth } = await sharp(path.join(sourceDir, mobile.replace(/^\.\.\//, ''))).metadata();
      if (mobileWidth < width) attributes += ` srcset="${mobile} ${mobileWidth}w, ${source} ${width}w" sizes="(max-width: 767px) 100vw, 960px"`;
    }
    return [source, attributes];
  }));
  return new Map(entries);
}

function renderArticleContent(content) {
  const items = Array.isArray(content) ? content : [content];
  return items.map((item) => {
    if (item?.type === 'table') {
      return `<div class="lux-reader-table-wrap"><table><tbody>${item.rows.map((row, rowIndex) => `<tr>${row.map((cell) => `<${rowIndex ? 'td' : 'th'}>${escapeHtml(cell)}</${rowIndex ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    if (item?.type === 'quote') {
      return `<blockquote class="lux-reader-indent-quote">${item.lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}</blockquote>`;
    }
    if (item?.type === 'strong') return `<p class="lux-reader-inline-heading"><strong>${escapeHtml(item.text)}</strong></p>`;
    if (typeof item === 'string' && item.startsWith('• ')) return `<ul class="lux-reader-prose-list"><li>${escapeHtml(item.slice(2))}</li></ul>`;
    return `<p>${escapeHtml(item)}</p>`;
  }).join('');
}

function breadcrumbHtml(lang, parentHref, parentLabel, title) {
  const home = lang === 'zh' ? '首页' : 'Home';
  const label = lang === 'zh' ? '面包屑导航' : 'Breadcrumb';
  return `<nav class="lux-breadcrumb" aria-label="${label}"><a href="index.html">${home}</a><span aria-hidden="true">/</span><a href="${parentHref}">${escapeHtml(parentLabel)}</a><span aria-hidden="true">/</span><span aria-current="page">${escapeHtml(title)}</span></nav>`;
}

function articlePageHtml(article) {
  const blogPage = pages.find((page) => page.lang === article.lang && page.key === 'blog');
  let html = fs.readFileSync(path.join(sourceDir, blogPage.file), 'utf8');
  html = html.replace(/<!-- lux:seo:start -->[\s\S]*?<!-- lux:seo:end -->/, `<!-- lux:seo:start -->\n<title>${escapeHtml(seoTitle(article.title, articleRoute(article)))}</title>\n<meta name="description" content="${escapeHtml(article.intro)}">\n<!-- lux:seo:end -->`);
  const alternate = articleInputs.find((candidate) => candidate.lang !== article.lang && candidate.slug === article.slug);
  html = html.replace(`<a class="active" href="#">${article.lang === 'zh' ? 'ZH' : 'EN'}</a>`, `<a class="active" href="<?php echo esc_url(luxureat_static_url('${articleRoute(article)}')); ?>">${article.lang === 'zh' ? 'ZH' : 'EN'}</a>`);
  if (alternate) {
    const currentBlogLink = article.lang === 'zh' ? '../en/blog.html' : '../zh/blog.html';
    html = html.replace(`href="${currentBlogLink}"`, `href="<?php echo esc_url(luxureat_static_url('${articleRoute(alternate)}')); ?>"`);
  }
  html = html.replace(/(<!-- lux:header:end -->)[\s\S]*?(<!-- lux:footer:start -->)/, `$1\n<?php if (!luxureat_cms_detail('${escapePhpString(`${article.lang}-academy-${article.slug}`)}', '${article.lang}', 'blog')): ?><main class="lux-article-page"><p role="status">${article.lang === 'zh' ? '内容暂时无法加载，请稍后重试。' : 'Content is temporarily unavailable. Please try again.'}</p></main><?php endif; ?>\n$2`);
  return convertHtmlSource(html, article.lang);
}

function detailPageHtml({ lang, pageKey, title, description, route, alternateRoute, body, searchTitle }) {
  const sourcePage = pages.find((page) => page.lang === lang && page.key === pageKey);
  let html = fs.readFileSync(path.join(sourceDir, sourcePage.file), 'utf8');
  html = html.replace(/<!-- lux:seo:start -->[\s\S]*?<!-- lux:seo:end -->/, `<!-- lux:seo:start -->\n<title>${escapeHtml(searchTitle || seoTitle(title, route))}</title>\n<meta name="description" content="${escapeHtml(description)}">\n<!-- lux:seo:end -->`);
  const otherLang = lang === 'zh' ? 'en' : 'zh';
  html = html.replace(`<a class="active" href="#">${lang === 'zh' ? 'ZH' : 'EN'}</a>`, `<a class="active" href="<?php echo esc_url(luxureat_static_url('${route}')); ?>">${lang === 'zh' ? 'ZH' : 'EN'}</a>`);
  const oldLanguageLink = lang === 'zh' ? `../en/${sourcePage.slug}.html` : `../zh/${sourcePage.slug}.html`;
  html = html.replace(`href="${oldLanguageLink}"`, `href="<?php echo esc_url(luxureat_static_url('${alternateRoute}')); ?>"`);
  html = html.replace(/(<!-- lux:header:end -->)[\s\S]*?(<!-- lux:footer:start -->)/, `$1\n${body}\n$2`);
  return convertHtmlSource(html, lang);
}

function productPageHtml(product) {
  const alternate = productInputs.find((candidate) => candidate.lang !== product.lang && candidate.id === product.id);
  const html = detailPageHtml({ lang: product.lang, pageKey: 'products', title: product.title, description: product.cardDesc || product.desc, route: productRoute(product), alternateRoute: productRoute(alternate || product), body: `<?php luxureat_render_product_detail('${escapePhpString(product.lang + '-' + product.id)}', '${product.lang}'); ?>` });
  return product.lang === 'zh' && product.category === 'caviar'
    ? html.replace(/(KingHwaOldSong|LuxurEatZhiSong)-(?:caviar-critical|labels-critical|site)\.woff2/g, '$1-caviar-detail.woff2').replaceAll('-site-font7', '')
    : html;
}

function brandNewsPageHtml(item) {
  const alternate = brandNewsInputs.find((candidate) => candidate.lang !== item.lang && candidate.id === item.id);
  const article = item.article;
  return detailPageHtml({ lang: item.lang, pageKey: 'news', title: article.title, searchTitle: article.seoTitle, description: article.metaDescription || article.intro, route: brandNewsRoute(item), alternateRoute: brandNewsRoute(alternate || item), body: `<?php if (!luxureat_cms_detail('${escapePhpString(item.id)}', '${item.lang}', 'news')): ?><main class="lux-article-page"><p role="status">${item.lang === 'zh' ? '内容暂时无法加载，请稍后重试。' : 'Content is temporarily unavailable. Please try again.'}</p></main><?php endif; ?>` });
}

function recipePageHtml(article) {
  const alternate = recipeInputs.find((candidate) => candidate.lang !== article.lang && candidate.slug === article.slug);
  return detailPageHtml({ lang: article.lang, pageKey: 'rituals', title: article.title, description: article.intro, route: recipeRoute(article), alternateRoute: recipeRoute(alternate || article), body: `<?php if (!luxureat_cms_detail('${escapePhpString(article.id)}', '${article.lang}', 'recipe')): ?><main class="lux-article-page"><p role="status">${article.lang === 'zh' ? '内容暂时无法加载，请稍后重试。' : 'Content is temporarily unavailable. Please try again.'}</p></main><?php endif; ?>` });
}

function buildRoutesPhp() {
  const lines = [
    '<?php',
    'return array(',
  ];
  for (const [lang, slug] of pageInputs) {
    const route = slug === 'index' ? lang : `${lang}/${slug}`;
    const file = slug === 'index' ? `pages/${lang}/index.php` : `pages/${lang}/${slug}.php`;
    lines.push(`    '${route}' => '${file}',`);
  }
  for (const lang of ['zh', 'en']) lines.push(`    '${lang === 'en' ? 'en/' : ''}blog/tartare' => 'pages/${lang}/blog/tartare.php',`);
  for (const article of articleInputs) {
    lines.push(`    '${articleRoute(article)}' => 'pages/${article.lang}/blog/${article.slug}.php',`);
  }
  for (const product of productInputs) {
    lines.push(`    '${productRoute(product)}' => 'pages/${product.lang}/product/${product.id}.php',`);
  }
  for (const recipe of recipeInputs) {
    lines.push(`    '${recipeRoute(recipe)}' => 'pages/${recipe.lang}/recipe/${recipe.slug}.php',`);
  }
  for (const item of brandNewsInputs) {
    lines.push(`    '${brandNewsRoute(item)}' => 'pages/${item.lang}/news/${item.id}.php',`);
  }
  lines.push(');', '');
  return lines.join('\n');
}

function styleCss() {
  return `/*
Theme Name: LuxurEat Static
Theme URI: https://github.com/errpenk/luxureat-website-source
Author: LuxurEat
Description: Static LuxurEat bilingual prototype packaged as a WordPress theme.
Version: 1.0.9
Requires at least: 6.2
Text Domain: luxureat-static
*/
`;
}

function phpList(values) {
  return `array(${values.map((value) => `'${escapePhpString(value)}'`).join(', ')})`;
}

function buildAssetCatalogPhp() {
  const catalog = Object.entries(scripts).map(([handle, script]) => {
    return `        '${escapePhpString(handle)}' => array('src' => '${escapePhpString(script.src)}', 'dependencies' => ${phpList(script.dependencies)}),`;
  }).join('\n');
  const byPath = [...pages.map((page) => {
    return `        '${escapePhpString(page.route)}' => ${phpList(page.key === 'home' ? ['image-variants', 'core', 'content-links', 'search', 'chat', 'home-interactions', 'buy-soon'] : page.scripts)},`;
  }), ...pages.filter(page => page.key === 'blog').map(page => `        '${page.lang === 'en' ? 'en/' : ''}blog/tartare' => ${phpList(page.scripts)},`), ...articleInputs.map((article) => `        '${articleRoute(article)}' => array('image-variants', 'core', 'content-links', 'search'),`), ...productInputs.map((product) => `        '${productRoute(product)}' => array('image-variants', 'core', 'content-links', 'search', 'buy-soon'),`), ...recipeInputs.map((recipe) => `        '${recipeRoute(recipe)}' => array('image-variants', 'core', 'content-links', 'search'),`), ...brandNewsInputs.map((item) => `        '${brandNewsRoute(item)}' => array('image-variants', 'core', 'content-links', 'search'),`)].join('\n');
  return { catalog, byPath };
}

function buildSeoCatalogPhp() {
  const pageRows = pages.map((page) => {
    const alternate = pages.find((candidate) => candidate.key === page.key && candidate.lang !== page.lang);
    return `        '${escapePhpString(page.route)}' => array('title' => '${escapePhpString(page.seo.title)}', 'description' => '${escapePhpString(page.seo.description)}', 'lang' => '${page.lang}', 'alternate' => '${escapePhpString(alternate?.route || page.route)}', 'indexable' => ${page.indexable === false ? 'false' : 'true'}, 'type' => 'WebPage', 'cms_kind' => 'page', 'cms_source' => '${escapePhpString(page.route)}', 'image' => 'media/brand/home-hero-truffle-poster.webp'),`;
  });
  const articleRows = articleInputs.map((article) => {
    const alternate = articleInputs.find((candidate) => candidate.lang !== article.lang && candidate.slug === article.slug);
    const image = String(article.image || '').split('/assets/')[1] || 'media/brand/home-hero-truffle-poster.webp';
    return `        '${articleRoute(article)}' => array('title' => '${escapePhpString(seoTitle(article.title, articleRoute(article)))}', 'description' => '${escapePhpString(article.intro)}', 'lang' => '${article.lang}', 'alternate' => '${alternate ? articleRoute(alternate) : articleRoute(article)}', 'indexable' => true, 'type' => 'Article', 'cms_kind' => 'blog', 'cms_source' => '${escapePhpString(`${article.lang}-academy-${article.slug}`)}', 'image' => '${escapePhpString(image)}', 'author' => 'LuxurEat'),`;
  });
  const productRows = productInputs.map((product) => {
    const alternate = productInputs.find((candidate) => candidate.lang !== product.lang && candidate.id === product.id);
    const image = String(product.image || '').split('/assets/')[1] || 'media/brand/home-hero-truffle-poster.webp';
    return `        '${productRoute(product)}' => array('title' => '${escapePhpString(product.title)} | LuxurEat', 'description' => '${escapePhpString(product.cardDesc || product.desc)}', 'lang' => '${product.lang}', 'alternate' => '${productRoute(alternate || product)}', 'indexable' => true, 'type' => 'WebPage', 'contentType' => 'Product', 'cms_kind' => 'product', 'cms_source' => '${escapePhpString(product.lang + '-' + product.id)}', 'image' => '${escapePhpString(image)}', 'sku' => '${escapePhpString(product.sku)}', 'brand' => '${escapePhpString(product.brand || 'LuxurEat')}', 'category' => '${escapePhpString(product.eyebrow)}'),`;
  });
  const recipeRows = recipeInputs.map((article) => {
    const alternate = recipeInputs.find((candidate) => candidate.lang !== article.lang && candidate.slug === article.slug);
    const image = String(article.image || '').split('/assets/')[1] || 'media/brand/home-hero-truffle-poster.webp';
    const minutes = String(article.recipe.time).match(/\d+/)?.[0];
    const nutrition = (article.recipe.nutrition || []).map(([label, value]) => `${label}: ${value}`).join('; ');
    return `        '${recipeRoute(article)}' => array('title' => '${escapePhpString(article.title)} | LuxurEat', 'description' => '${escapePhpString(article.intro)}', 'lang' => '${article.lang}', 'alternate' => '${recipeRoute(alternate || article)}', 'indexable' => true, 'type' => 'Recipe', 'cms_kind' => 'recipe', 'cms_source' => '${escapePhpString(article.id)}', 'image' => '${escapePhpString(image)}', 'category' => '${escapePhpString(article.eyebrow)}', 'totalTime' => '${minutes ? `PT${minutes}M` : ''}', 'yield' => '${escapePhpString(article.recipe.servings)}', 'ingredients' => ${phpList(article.recipe.ingredients)}, 'instructions' => ${phpList(article.recipe.steps)}, 'nutrition' => '${escapePhpString(nutrition)}'),`;
  });
  const brandNewsRows = brandNewsInputs.map((item) => {
    const alternate = brandNewsInputs.find((candidate) => candidate.lang !== item.lang && candidate.id === item.id);
    const image = String(item.cardImage || '').split('/assets/')[1] || 'media/brand/home-hero-truffle-poster.webp';
    return `        '${brandNewsRoute(item)}' => array('title' => '${escapePhpString(item.article.seoTitle || seoTitle(item.article.title, brandNewsRoute(item)))}', 'description' => '${escapePhpString(item.article.metaDescription || item.article.intro)}', 'lang' => '${item.lang}', 'alternate' => '${brandNewsRoute(alternate || item)}', 'indexable' => true, 'type' => 'NewsArticle', 'cms_kind' => 'news', 'cms_source' => '${escapePhpString(item.id)}', 'image' => '${escapePhpString(image)}', 'datePublished' => '${escapePhpString(item.date)}', 'author' => '${escapePhpString(item.article.author || 'LuxurEat')}'),`;
  });
  const topicRows = ['zh', 'en'].map(lang => `        '${lang === 'en' ? 'en/' : ''}blog/tartare' => array('title' => '${lang === 'zh' ? '塔塔料理：海鲜、鱼肉与肉类塔塔' : 'Tartare: Seafood, Fish and Meat'} | LuxurEat', 'description' => '${lang === 'zh' ? '探索 LuxurEat 与 Ugolini Group 的塔塔系列、食材选择、风味搭配与专业餐桌呈现。' : 'Explore LuxurEat and Ugolini Group tartare, ingredient selection, flavour pairings and professional presentation.'}', 'lang' => '${lang}', 'alternate' => '${lang === 'zh' ? 'en/' : ''}blog/tartare', 'indexable' => true, 'type' => 'CollectionPage', 'cms_kind' => 'page', 'cms_source' => '${lang === 'en' ? 'en/' : ''}blog/tartare'),`);
  return [...pageRows, ...articleRows, ...productRows, ...recipeRows, ...brandNewsRows, ...topicRows].join('\n');
}

function functionsPhp() {
  const { catalog, byPath } = buildAssetCatalogPhp();
  const eventIds = [...new Set(eventInputs.map((event) => event.id))];
  return `<?php
if (!defined('ABSPATH')) {
    exit;
}

function luxureat_origin_upload_images($content) {
    return preg_replace('~https?://i[0-9]+\\.wp\\.com/luxureat\\.cn/wp-content/uploads/~', 'https://luxureat.cn/wp-content/uploads/', $content);
}
add_filter('the_content', 'luxureat_origin_upload_images', PHP_INT_MAX);

function luxureat_cms_responsive_images($content) {
    $tags = new WP_HTML_Tag_Processor(luxureat_origin_upload_images($content));
    while ($tags->next_tag('IMG')) {
        $src = $tags->get_attribute('src');
        if (!is_string($src) || strpos($src, home_url('/wp-content/uploads/')) !== 0) continue;
        $id = attachment_url_to_postid(strtok($src, '?'));
        if (!$id) continue;
        $meta = wp_get_attachment_metadata($id);
        if (!$meta || empty($meta['width']) || empty($meta['height'])) continue;
        if (!$tags->get_attribute('width')) $tags->set_attribute('width', $meta['width']);
        if (!$tags->get_attribute('height')) $tags->set_attribute('height', $meta['height']);
        if (!$tags->get_attribute('srcset')) {
            $srcset = wp_get_attachment_image_srcset($id, 'full', $meta);
            if ($srcset) {
                $tags->set_attribute('srcset', $srcset);
                $tags->set_attribute('sizes', '(max-width: 767px) 100vw, 960px');
            }
        }
        if ($tags->get_attribute('alt') === null) $tags->set_attribute('alt', get_post_meta($id, '_wp_attachment_image_alt', true));
        if (!$tags->get_attribute('loading')) $tags->set_attribute('loading', 'lazy');
        if ($tags->get_attribute('loading') === 'lazy' && $tags->get_attribute('srcset')) {
            $sizes = $tags->get_attribute('sizes') ?: '100vw';
            if (strpos($sizes, 'auto') !== 0) $tags->set_attribute('sizes', 'auto, ' . $sizes);
        }
        $tags->set_attribute('decoding', 'async');
    }
    return $tags->get_updated_html();
}
add_filter('the_content', 'luxureat_cms_responsive_images', PHP_INT_MAX);
require_once __DIR__ . '/page-migration.php';
require_once __DIR__ . '/news-migration.php';
require_once __DIR__ . '/catalog-sync.php';
require_once __DIR__ . '/content-seed.php';
require_once __DIR__ . '/content-runtime.php';
require_once __DIR__ . '/product-detail.php';
require_once __DIR__ . '/product-editor.php';
require_once __DIR__ . '/recipe-runtime.php';
require_once __DIR__ . '/recipe-editor.php';
require_once __DIR__ . '/event-runtime.php';
require_once __DIR__ . '/event-editor.php';
require_once __DIR__ . '/story-runtime.php';
require_once __DIR__ . '/story-editor.php';
require_once __DIR__ . '/page-media.php';
require_once __DIR__ . '/page-background.php';
require_once __DIR__ . '/shared-content.php';
require_once __DIR__ . '/collection-pages.php';
require_once __DIR__ . '/native-seo.php';
require_once __DIR__ . '/legacy-media.php';
add_action('after_setup_theme', function () { add_theme_support('post-thumbnails'); });
require_once __DIR__ . '/public-content.php';
require_once __DIR__ . '/editorial-maintenance.php';
require_once __DIR__ . '/content-preparation.php';

function luxureat_static_routes() {
    $routes = require get_template_directory() . '/routes.php';
    return is_array($routes) ? $routes : array();
}

function luxureat_cms_posts($kind) {
    static $cache = array();
    if (isset($cache[$kind])) return $cache[$kind];
    $posts = get_posts(array(
        'post_type' => 'post', 'post_status' => 'publish',
        'numberposts' => -1, 'has_password' => false, 'meta_key' => '_luxureat_kind', 'meta_value' => $kind,
    ));
    $result = array();
    foreach ($posts as $post) {
        $source_id = get_post_meta($post->ID, '_luxureat_source_id', true);
        if (!$source_id) continue;
        $result[$source_id . ':' . get_post_meta($post->ID, '_luxureat_lang', true)] = $post;
    }
    return $cache[$kind] = $result;
}

function luxureat_cms_post($source_id, $lang, $kind) {
    static $cache = array();
    if (!isset($cache[$kind])) $cache[$kind] = luxureat_cms_posts($kind);
    return isset($cache[$kind][$source_id . ':' . $lang]) ? $cache[$kind][$source_id . ':' . $lang] : null;
}

function luxureat_cms_payload($kind, $language = '') {
    $result = array();
    foreach (luxureat_cms_posts($kind) as $post) {
        $id = get_post_meta($post->ID, '_luxureat_source_id', true);
        $lang = get_post_meta($post->ID, '_luxureat_lang', true);
        if ($language !== '' && $lang !== $language) continue;
        $image = get_the_post_thumbnail_url($post->ID, 'medium_large');
        $record = array(
            'title' => html_entity_decode(get_the_title($post), ENT_QUOTES | ENT_HTML5, 'UTF-8'),
            'intro' => html_entity_decode(get_the_excerpt($post), ENT_QUOTES | ENT_HTML5, 'UTF-8'),
            'image' => $image ? luxureat_origin_upload_images($image) : '',
        );
        if ($kind !== 'blog') {
            $record['cmsHtml'] = apply_filters('the_content', $post->post_content);
        }
        if ($kind === 'blog') $record['date'] = get_the_date('Y-m-d H:i:s', $post);
        if ($kind === 'news') $record['date'] = get_the_date('Y-m-d', $post);
        if ($kind === 'news') $record['category'] = get_post_meta($post->ID, '_luxureat_news_category', true);
        if ($kind === 'gallery') {
            $video_id = (int) get_post_meta($post->ID, '_luxureat_video_attachment_id', true);
            $video_url = $video_id ? wp_get_attachment_url($video_id) : '';
            if (preg_match('/<video\\b[^>]*\\bsrc=["\\\']([^"\\\']+)/i', $post->post_content, $video_match)) {
                $video_url = esc_url_raw(html_entity_decode($video_match[1], ENT_QUOTES));
            }
            $record['src'] = $video_url ? $video_url : '';
            $poster_url = $record['image'];
            if (preg_match('/<video\\b[^>]*\\bposter=["\\\']([^"\\\']+)/i', $post->post_content, $poster_match)) {
                $poster_url = esc_url_raw(html_entity_decode($poster_match[1], ENT_QUOTES));
            }
            $record['poster'] = $poster_url;
            $record['eventId'] = get_post_meta($post->ID, '_luxureat_event_id', true);
            $record['date'] = get_post_meta($post->ID, '_luxureat_date', true);
            $record['lang'] = $lang;
        }
        $result[$id . ':' . $lang] = $record;
    }
    return $result;
}

function luxureat_cms_detail($source_id, $lang, $kind) {
    $post = luxureat_cms_post($source_id, $lang, $kind);
    if (!$post) return false;
    if ($kind === 'news') {
        $image = get_the_post_thumbnail_url($post->ID, 'full');
        $title = get_the_title($post);
        $parent_url = luxureat_static_url($lang . '/brand');
        $category = get_post_meta($post->ID, '_luxureat_news_category', true);
        echo '<main class="lux-article-page"><nav class="lux-breadcrumb"><a href="' . esc_url($parent_url) . '">' . esc_html($lang === 'zh' ? '品牌新闻' : 'Brand News') . '</a><span> / </span><span>' . esc_html($title) . '</span></nav><article class="lux-brand-news-reader lux-brand-news-seo-page">';
        if ($image) echo '<figure class="lux-brand-news-hero">' . luxureat_origin_upload_images(wp_get_attachment_image(get_post_thumbnail_id($post->ID), 'large', false, array('alt' => $title, 'loading' => 'eager', 'fetchpriority' => 'high', 'decoding' => 'async', 'sizes' => '(max-width: 760px) 100vw, 1100px'))) . '</figure>';
        echo '<div class="lux-brand-news-sheet"><header><p class="lux-brand-news-meta"><span>' . esc_html(get_the_date($lang === 'zh' ? 'Y年n月j日' : 'F j, Y', $post)) . '</span><span>' . esc_html($category) . '</span><span>LuxurEat</span></p><h1 id="lux-reader-title">' . esc_html($title) . '</h1><p class="lux-brand-news-intro">' . esc_html(get_the_excerpt($post)) . '</p></header><div class="lux-brand-news-copy lux-cms-prose">' . luxureat_origin_upload_images(apply_filters('the_content', $post->post_content)) . '</div></div></article></main>';
        return true;
    }
    $title = get_the_title($post);
    $image = get_the_post_thumbnail_url($post->ID, 'full');
    $parent = $kind === 'recipe' ? ($lang === 'zh' ? '食谱艺术' : 'Recipes') : ($lang === 'zh' ? '知识博客' : 'Knowledge Blog');
    $parent_url = luxureat_static_url($lang . '/' . ($kind === 'recipe' ? 'recipe' : 'blog'));
    echo '<main class="lux-article-page"><nav class="lux-breadcrumb"><a href="' . esc_url($parent_url) . '">' . esc_html($parent) . '</a><span> / </span><span>' . esc_html($title) . '</span></nav>';
    echo '<article class="lux-reader-layout lux-academy-reader"><section class="lux-reader-hero"><div class="lux-reader-hero-copy"><h1 id="lux-reader-title">' . esc_html($title) . '</h1><p class="lux-reader-summary">' . esc_html(get_the_excerpt($post)) . '</p></div>';
    if ($image) echo '<figure class="lux-reader-cover">' . luxureat_origin_upload_images(wp_get_attachment_image(get_post_thumbnail_id($post->ID), 'large', false, array('loading' => 'eager', 'fetchpriority' => 'high', 'decoding' => 'async', 'sizes' => '(max-width: 708px) calc(100vw - 28px), (max-width: 840px) 680px, (max-width: 1220px) calc(42.5vw - 34px), 485px'))) . '</figure>';
    $content = luxureat_origin_upload_images(apply_filters('the_content', $post->post_content));
    if ($kind === 'recipe') $content = luxureat_cms_recipe_content($content, $source_id, $image);
    echo '</section><section class="lux-reader-content"><aside class="lux-reader-aside"><a href="' . esc_url($parent_url) . '">' . esc_html($lang === 'zh' ? '返回' . $parent : 'Back to ' . $parent) . '</a></aside><div class="lux-reader-copy lux-cms-prose">' . $content . '</div></section></article></main>';
    return true;
}

function luxureat_static_aliases() {
    return array(
        'index.html' => 'zh',
        'zh/index.html' => 'zh',
        'en/index.html' => 'en',
        'zh/about-us' => 'zh/about-us',
        'zh/about-us.html' => 'zh/about-us',
        'zh/product' => 'zh/product',
        'zh/product.html' => 'zh/product',
        'zh/recipe' => 'zh/recipe',
        'zh/recipe.html' => 'zh/recipe',
        'zh/brand' => 'zh/brand',
        'zh/brand.html' => 'zh/brand',
        'zh/gallery' => 'zh/gallery',
        'zh/gallery.html' => 'zh/gallery',
        'zh/blog' => 'zh/blog',
        'zh/blog.html' => 'zh/blog',
        'zh/new' => 'zh/new',
        'zh/new.html' => 'zh/new',
        'zh/cooperation' => 'zh/cooperation',
        'zh/cooperation.html' => 'zh/cooperation',
        'zh/certification' => 'zh/certification',
        'zh/certification.html' => 'zh/certification',
        'zh/china-market-insights' => 'zh/china-market-insights',
        'zh/china-market-insights.html' => 'zh/china-market-insights',
        'zh/import-export-services' => 'zh/import-export-services',
        'zh/import-export-services.html' => 'zh/import-export-services',
        'zh/contact' => 'zh/contact',
        'zh/contact.html' => 'zh/contact',
        'en/about-us.html' => 'en/about-us',
        'en/product.html' => 'en/product',
        'en/recipe.html' => 'en/recipe',
        'en/brand.html' => 'en/brand',
        'en/gallery.html' => 'en/gallery',
        'en/blog.html' => 'en/blog',
        'en/cooperation.html' => 'en/cooperation',
        'en/certification.html' => 'en/certification',
        'en/contact.html' => 'en/contact',
        'about-us' => 'zh/about-us',
        'about-us.html' => 'zh/about-us',
        'journal' => 'zh/about-us',
        'journal.html' => 'zh/about-us',
        'product' => 'zh/product',
        'product.html' => 'zh/product',
        'caviar' => 'zh/product',
        'caviar.html' => 'zh/product',
        'recipe' => 'zh/recipe',
        'recipe.html' => 'zh/recipe',
        'rituals' => 'zh/recipe',
        'rituals.html' => 'zh/recipe',
        'brand' => 'zh/brand',
        'brand.html' => 'zh/brand',
        'gallery' => 'zh/gallery',
        'gallery.html' => 'zh/gallery',
        'news' => 'zh/brand',
        'news.html' => 'zh/brand',
        'blog' => 'zh/blog',
        'blog.html' => 'zh/blog',
        'new' => 'zh/new',
        'new.html' => 'zh/new',
        'cooperation' => 'zh/cooperation',
        'cooperation.html' => 'zh/cooperation',
        'gifting' => 'zh/cooperation',
        'gifting.html' => 'zh/cooperation',
        'china-market-insights' => 'zh/china-market-insights',
        'china-market-insights.html' => 'zh/china-market-insights',
        'import-export-services' => 'zh/import-export-services',
        'import-export-services.html' => 'zh/import-export-services',
        'certification' => 'zh/certification',
        'certification.html' => 'zh/certification',
        'contact' => 'zh/contact',
        'contact.html' => 'zh/contact',
        'en/journal' => 'en/about-us',
        'en/journal.html' => 'en/about-us',
        'en/products' => 'en/product',
        'en/products.html' => 'en/product',
        'en/caviar' => 'en/product',
        'en/caviar.html' => 'en/product',
        'en/rituals' => 'en/recipe',
        'en/rituals.html' => 'en/recipe',
        'en/news' => 'en/brand',
        'en/news.html' => 'en/brand',
        'en/new.html' => 'en/new',
        'en/gifting' => 'en/cooperation',
        'en/gifting.html' => 'en/cooperation',
        'en/private' => 'en/cooperation',
        'en/private.html' => 'en/cooperation',
        'en/china-market-insights.html' => 'en/china-market-insights',
        'en/import-export-services.html' => 'en/import-export-services',
        'private-selection' => 'en/cooperation',
        'private-selection.html' => 'en/cooperation',
        'product-imperial-beluga' => 'zh/product',
        'product-imperial-beluga.html' => 'zh/product',
        'trufflelixir-where-truffle-meets-the-world-of-sweets' => 'en/news/truffelixir-sweet-world',
    );
}

function luxureat_static_normalize_path($path) {
    $path = is_string($path) ? $path : '';
    $path = trim($path);
    $path = trim($path, '/');
    $path = preg_replace('#/+#', '/', $path);
    return $path ? $path : '';
}

function luxureat_static_pretty_paths() {
    return array(
        'zh' => '/',
        'zh/product' => '/product/',
        'zh/recipe' => '/recipe/',
        'zh/about-us' => '/about-us/',
        'zh/brand' => '/brand/',
        'zh/gallery' => '/gallery/',
        'zh/blog' => '/blog/',
        'zh/new' => '/new/',
        'zh/cooperation' => '/cooperation/',
        'zh/certification' => '/certification/',
        'zh/china-market-insights' => '/china-market-insights/',
        'zh/import-export-services' => '/import-export-services/',
        'zh/contact' => '/contact/',
        'en' => '/en/',
        'en/product' => '/en/product/',
        'en/recipe' => '/en/recipe/',
        'en/about-us' => '/en/about-us/',
        'en/brand' => '/en/brand/',
        'en/gallery' => '/en/gallery/',
        'en/blog' => '/en/blog/',
        'en/new' => '/en/new/',
        'en/cooperation' => '/en/cooperation/',
        'en/certification' => '/en/certification/',
        'en/china-market-insights' => '/en/china-market-insights/',
        'en/import-export-services' => '/en/import-export-services/',
        'en/contact' => '/en/contact/',
    );
}

function luxureat_static_url($path = 'zh', $suffix = '') {
    $path = luxureat_static_normalize_path($path);
    $suffix = is_string($suffix) ? $suffix : '';
    $pretty_paths = luxureat_static_pretty_paths();
    $home = untrailingslashit((string) get_option('home'));

    $route = isset($pretty_paths[$path])
        ? $pretty_paths[$path]
        : '/' . $path . '/';
    $url = $home . $route;

    return $url . $suffix;
}

function luxureat_static_current_path() {
    $query_path = get_query_var('luxureat_path');
    if (is_string($query_path) && $query_path !== '') {
        return luxureat_static_normalize_path($query_path);
    }

    $request_uri = isset($_SERVER['REQUEST_URI']) ? wp_unslash($_SERVER['REQUEST_URI']) : '/';
    $request_path = parse_url($request_uri, PHP_URL_PATH);
    $home_path = parse_url((string) get_option('home'), PHP_URL_PATH);

    $request_path = is_string($request_path) ? $request_path : '/';
    $home_path = is_string($home_path) ? $home_path : '/';

    if ($home_path !== '/' && strpos($request_path, $home_path) === 0) {
        $request_path = substr($request_path, strlen($home_path));
    }

    return luxureat_static_normalize_path($request_path);
}

function luxureat_static_is_allowed_public_query($key, $route) {
    if (strpos($key, 'utm_') === 0 || strpos($key, 'attribute_') === 0) {
        return true;
    }

    if (in_array($key, array('gclid', 'dclid', 'fbclid', 'msclkid', '_gl'), true)) {
        return true;
    }

    return in_array($route, array('zh/product', 'en/product'), true) && $key === 'category';
}

function luxureat_static_reject_noncanonical_requests() {
    if (
        is_admin()
        || is_user_logged_in()
        || (function_exists('wp_doing_ajax') && wp_doing_ajax())
        || (function_exists('wp_doing_cron') && wp_doing_cron())
    ) {
        return;
    }

    $method = isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string) $_SERVER['REQUEST_METHOD']) : 'GET';
    if (!in_array($method, array('GET', 'HEAD'), true)) {
        return;
    }

    $request_uri = isset($_SERVER['REQUEST_URI']) ? wp_unslash($_SERVER['REQUEST_URI']) : '/';
    $request_path = parse_url($request_uri, PHP_URL_PATH);
    $request_path = luxureat_static_normalize_path(is_string($request_path) ? $request_path : '');
    $gone_paths = array('product-category/uncategorized');
    $gone = in_array($request_path, $gone_paths, true);

    $route = $request_path === '' ? 'zh' : $request_path;
    $aliases = luxureat_static_aliases();
    if (isset($aliases[$route])) {
        $route = $aliases[$route];
    }
    $public_route = isset(luxureat_static_routes()[$route]);

    $raw_query = parse_url($request_uri, PHP_URL_QUERY);
    if (!$gone && $public_route && is_string($raw_query) && $raw_query !== '') {
        $decoded_query = rawurldecode($raw_query);
        $gone = preg_match('/^[A-Za-z]=[0-9]{7,}$/', $decoded_query) === 1
            || preg_match('#^[^=&]+/[^=&]+\\.html(?:&.*)?$#i', $decoded_query) === 1;

        if (!$gone) {
            $query = array();
            wp_parse_str($raw_query, $query);
            foreach (array_keys($query) as $key) {
                if (!luxureat_static_is_allowed_public_query((string) $key, $route)) {
                    $gone = true;
                    break;
                }
            }
        }
    }

    if (!$gone) {
        return;
    }

    // WP Super Cache does not recognize 410 and can replay its cached body as HTTP 200.
    if (!defined('DONOTCACHEPAGE')) {
        define('DONOTCACHEPAGE', true);
    }
    status_header(410);
    nocache_headers();
    header('X-Robots-Tag: noindex, nofollow', true);
    header('Content-Type: text/html; charset=UTF-8');
    if ($method !== 'HEAD') {
        echo '<!doctype html><html><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>Gone</title></head><body><h1>410 Gone</h1></body></html>';
    }
    exit;
}
add_action('template_redirect', 'luxureat_static_reject_noncanonical_requests', -200);

function luxureat_static_redirect_legacy_aliases() {
    if (is_admin() || (function_exists('wp_doing_ajax') && wp_doing_ajax())) {
        return;
    }

    $request_uri = isset($_SERVER['REQUEST_URI']) ? wp_unslash($_SERVER['REQUEST_URI']) : '/';
    $request_path = parse_url($request_uri, PHP_URL_PATH);
    $request_path = luxureat_static_normalize_path(is_string($request_path) ? $request_path : '');
    if (preg_match('#^(en/)?events/([a-z0-9-]+)$#', $request_path, $matches) && in_array($matches[2], ${phpList(eventIds)}, true)) {
        $brand_route = empty($matches[1]) ? 'zh/brand' : 'en/brand';
        wp_safe_redirect(luxureat_static_url($brand_route, '#event-' . rawurlencode($matches[2])), 301);
        exit;
    }
    $aliases = luxureat_static_aliases();

    if (isset($aliases[$request_path])) {
        $target_path = $aliases[$request_path];
        $pretty_paths = luxureat_static_pretty_paths();
        $canonical_request_path = isset($pretty_paths[$target_path])
            ? trim($pretty_paths[$target_path], '/')
            : '';
        if ($canonical_request_path === $request_path) {
            return;
        }
        wp_safe_redirect(luxureat_static_url($target_path), 301);
        exit;
    }
}
add_action('template_redirect', 'luxureat_static_redirect_legacy_aliases', -150);

function luxureat_static_disable_consumer_commerce() {
    if (is_admin() || (function_exists('wp_doing_ajax') && wp_doing_ajax())) {
        return;
    }
    $path = luxureat_static_current_path();
    $is_consumer_page = in_array($path, array('cart', 'checkout', 'my-account', 'en/cart', 'en/checkout', 'en/my-account'), true)
        || (function_exists('is_cart') && is_cart())
        || (function_exists('is_checkout') && is_checkout())
        || (function_exists('is_account_page') && is_account_page());
    if (!$is_consumer_page) {
        return;
    }
    $language = $path === 'en' || strpos($path, 'en/') === 0 ? 'en' : 'zh';
    wp_safe_redirect(luxureat_static_url($language . '/product'), 301);
    exit;
}
add_action('template_redirect', 'luxureat_static_disable_consumer_commerce', -50);

function luxureat_static_publish_root_metadata() {
    if (!is_writable(ABSPATH)) {
        return;
    }

    foreach (array('robots.txt', 'llms.txt', 'sitemap.xml', '.well-known/ard.json') as $filename) {
        $source = get_template_directory() . '/' . $filename;
        $target = trailingslashit(ABSPATH) . $filename;
        if (!is_readable($source)) {
            continue;
        }

        $contents = $filename === 'sitemap.xml' ? luxureat_seo_sitemap() : file_get_contents($source);
        $target_hash = is_readable($target) ? hash_file('sha256', $target) : false;
        if ($contents === false || (is_string($target_hash) && hash_equals(hash('sha256', $contents), $target_hash))) {
            continue;
        }

        if (strpos($filename, '/') !== false && !is_dir(dirname($target))) {
            wp_mkdir_p(dirname($target));
        }
        $temporary = $target . '.luxureat.tmp';
        if (file_put_contents($temporary, $contents, LOCK_EX) !== false) {
            @chmod($temporary, 0644);
            @rename($temporary, $target);
        }
        if (is_file($temporary)) {
            @unlink($temporary);
        }
    }
}
add_action('after_setup_theme', 'luxureat_static_publish_root_metadata', 1);

function luxureat_static_search_metadata_endpoint() {
    $request_uri = isset($_SERVER['REQUEST_URI']) ? wp_unslash($_SERVER['REQUEST_URI']) : '';
    $request_path = parse_url($request_uri, PHP_URL_PATH);
    $files = array(
        '/google053137c136af2773.html' => array('google053137c136af2773.html', 'text/html; charset=UTF-8'),
        '/robots.txt' => array('robots.txt', 'text/plain; charset=UTF-8'),
        '/llms.txt' => array('llms.txt', 'text/plain; charset=UTF-8'),
        '/.well-known/ard.json' => array('.well-known/ard.json', 'application/ard+json; charset=UTF-8'),
        '/sitemap.xml' => array('sitemap.xml', 'application/xml; charset=UTF-8'),
        '/catalogues/tin-caviar-brochure.pdf' => array('assets/documents/tin-caviar-brochure.pdf', 'application/pdf'),
        '/catalogues/luxureat-brochure.pdf' => array('assets/documents/luxureat-brochure.pdf', 'application/pdf'),
    );

    if (!isset($files[$request_path])) {
        return;
    }

    if ($request_path === '/sitemap.xml') {
        status_header(200); nocache_headers();
        header('Content-Type: application/xml; charset=UTF-8');
        if (strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD') echo luxureat_seo_sitemap();
        exit;
    }
    $file = get_template_directory() . '/' . $files[$request_path][0];
    if (!is_file($file) || !is_readable($file)) {
        return;
    }

    if ($files[$request_path][1] === 'application/pdf') {
        wp_safe_redirect(get_template_directory_uri() . '/' . $files[$request_path][0], 302);
        exit;
    }
    status_header(200);
    header_remove('X-Robots-Tag');
    header_remove('X-Powered-By');
    header_remove('Set-Cookie');
    header_remove('Pragma');
    header_remove('Expires');
    header_remove('Vary');
    header('Content-Type: ' . $files[$request_path][1], true);
    header('Cache-Control: public, max-age=3600, stale-while-revalidate=86400', true);
    header('Expires: ' . gmdate('D, d M Y H:i:s', time() + HOUR_IN_SECONDS) . ' GMT', true);
    header('Vary: Accept-Encoding', true);
    header('X-Content-Type-Options: nosniff', true);
    if (!isset($_SERVER['REQUEST_METHOD']) || strtoupper((string) $_SERVER['REQUEST_METHOD']) !== 'HEAD') {
        readfile($file);
    }
    exit;
}
add_action('init', 'luxureat_static_search_metadata_endpoint', -100);

function luxureat_static_search_dates_endpoint() {
    $request_uri = isset($_SERVER['REQUEST_URI']) ? wp_unslash($_SERVER['REQUEST_URI']) : '';
    if (parse_url($request_uri, PHP_URL_PATH) !== '/luxureat-search-dates.json') return;
    $dates = array();
    foreach (luxureat_cms_posts('blog') as $post) {
        $id = get_post_meta($post->ID, '_luxureat_source_id', true);
        if ($id) $dates[$id] = get_the_date('Y-m-d H:i:s', $post);
    }
    header('Content-Type: application/json; charset=UTF-8');
    header('Cache-Control: public, max-age=300, stale-while-revalidate=300');
    echo wp_json_encode($dates);
    exit;
}
add_action('init', 'luxureat_static_search_dates_endpoint', -99);

function luxureat_sogou_site_verification() {
    $request_uri = isset($_SERVER['REQUEST_URI']) ? wp_unslash($_SERVER['REQUEST_URI']) : '';
    if (parse_url($request_uri, PHP_URL_PATH) !== '/sogousiteverification.txt') {
        return;
    }

    $file = get_template_directory() . '/sogousiteverification.txt';
    if (!is_file($file) || !is_readable($file)) {
        return;
    }

    status_header(200);
    nocache_headers();
    header('Content-Type: text/plain; charset=UTF-8');
    readfile($file);
    exit;
}
add_action('template_redirect', 'luxureat_sogou_site_verification', -100);

function luxureat_baidu_site_verification() {
    $request_uri = isset($_SERVER['REQUEST_URI']) ? wp_unslash($_SERVER['REQUEST_URI']) : '';
    if (parse_url($request_uri, PHP_URL_PATH) !== '/baidu_verify_codeva-unoYAk5W8p.html') {
        return;
    }

    status_header(200);
    nocache_headers();
    header('Content-Type: text/html; charset=UTF-8');
    echo '6c9c028426f2f70621969ba37ffb0ae3';
    exit;
}
add_action('template_redirect', 'luxureat_baidu_site_verification', -100);

function luxureat_cms_canonical($canonical) {
    if (!is_singular('post') || is_preview()) return $canonical;
    $post = get_queried_object();
    if (!$post || $post->post_status !== 'publish') return $canonical;
    $source = get_post_meta($post->ID, '_luxureat_source_id', true);
    $lang = get_post_meta($post->ID, '_luxureat_lang', true);
    $kind = get_post_meta($post->ID, '_luxureat_kind', true);
    if (!$source || !$lang || !$kind) return $canonical;
    foreach (luxureat_static_seo_catalog() as $route => $meta) {
        if (($meta['cms_source'] ?? '') === $source && ($meta['cms_kind'] ?? '') === $kind && $meta['lang'] === $lang) {
            return luxureat_seo_canonical($post, $route);
        }
    }
    return $canonical;
}
add_filter('wpseo_canonical', 'luxureat_cms_canonical');
add_filter('wpseo_opengraph_url', 'luxureat_cms_canonical');

function luxureat_static_disable_yoast_output() {
    $path = luxureat_static_current_path();
    $path = $path === '' || $path === '__home' ? 'zh' : $path;
    $aliases = luxureat_static_aliases();
    $route = isset($aliases[$path]) ? $aliases[$path] : $path;
    if (!isset(luxureat_static_seo_catalog()[$route]) || !function_exists('YoastSEO')) {
        return;
    }

    $front_end = YoastSEO()->classes->get(Yoast\\WP\\SEO\\Integrations\\Front_End_Integration::class);
    remove_action('wpseo_head', array($front_end, 'present_head'), -9999);
}
add_action('template_redirect', 'luxureat_static_disable_yoast_output', -20);

function luxureat_static_public_plugin_output() {
    $path = luxureat_static_current_path();
    $path = $path === '' || $path === '__home' ? 'zh' : $path;
    $aliases = luxureat_static_aliases();
    $route = isset($aliases[$path]) ? $aliases[$path] : $path;
    if (!isset(luxureat_static_seo_catalog()[$route]) && !is_singular('post')) return;
    add_filter('jetpack_photon_skip_image', '__return_true');
    if (!is_user_logged_in() && in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', array('GET', 'HEAD'), true)) {
        // Newsletter proofs expire in 15 minutes, so cached HTML must stay younger.
        do_action('litespeed_control_set_ttl', 300);
    }
    global $wp_filter;
    foreach (array('wp' => 'baiduseo_init_session', 'wp_head' => 'baiduseo_mainpage') as $hook => $method) {
        if ($hook === 'wp' && (is_user_logged_in() || !in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', array('GET', 'HEAD'), true))) continue;
        if (!isset($wp_filter[$hook])) continue;
        // The theme owns public metadata; anonymous content needs no SEO-plugin session.
        foreach ($wp_filter[$hook]->callbacks as $priority => $callbacks) {
            foreach ($callbacks as $entry) {
                $callback = $entry['function'];
                if (is_array($callback) && $callback[0] instanceof baiduseo_common && $callback[1] === $method) {
                    remove_action($hook, $callback, $priority);
                }
            }
        }
    }
}
add_action('wp', 'luxureat_static_public_plugin_output', 0);

function luxureat_static_seo_head() {
    $path = luxureat_static_current_path();
    $path = $path === '' || $path === '__home' ? 'zh' : $path;
    $aliases = luxureat_static_aliases();
    $route = isset($aliases[$path]) ? $aliases[$path] : $path;
    $catalog = luxureat_static_seo_catalog();
    if (!isset($catalog[$route])) {
        return;
    }

    $meta = $catalog[$route];
    if (!luxureat_content_route_available($route)) return;
    $post = get_post($meta['native_id']);
    if (($meta['cms_kind'] ?? '') !== 'page') {
        if ($post) {
            $meta['datePublished'] = get_the_date('c', $post);
            $meta['dateModified'] = get_the_modified_date('c', $post);
        }
    }
    if ($post && ($meta['cms_kind'] ?? '') === 'recipe') {
        $article = luxureat_recipe_article($post);
        if (is_wp_error($article)) return;
        $meta = array_replace($meta, luxureat_recipe_seo($article));
    }
    $canonical = luxureat_seo_canonical($post, $route);
    $robots = array();
    if (!$meta['indexable'] || (in_array($route, array('zh/product', 'en/product'), true) && isset($_GET['category']))) $robots[] = 'noindex';
    if (get_post_meta($post->ID, '_yoast_wpseo_meta-robots-nofollow', true) === '1') $robots[] = 'nofollow';
    foreach (explode(',', (string) get_post_meta($post->ID, '_yoast_wpseo_meta-robots-adv', true)) as $token) if (in_array(trim($token), array('noimageindex', 'noarchive', 'nosnippet'), true)) $robots[] = trim($token);
    if ($robots) echo '<meta name="robots" content="' . esc_attr(implode(', ', array_unique($robots))) . '">' . "\n";
    $image = luxureat_seo_image($post);
    $twitter_image = metadata_exists('post', $post->ID, '_yoast_wpseo_twitter-image') || metadata_exists('post', $post->ID, '_yoast_wpseo_twitter-image-id') ? luxureat_seo_image($post, 'twitter') : $image;
    $site = get_option('wpseo_titles', array());
    $site_name = $site['website_name'] ?? get_bloginfo('name');
    $publisher = array('@type'=>'Organization', 'name'=>$site['company_name'] ?? $site_name, 'url'=>luxureat_static_url('zh'));
    $logo = !empty($site['company_logo_id']) ? wp_get_attachment_image_url((int) $site['company_logo_id'], 'full') : '';
    if ($logo) $publisher['logo'] = array('@type'=>'ImageObject', 'url'=>$logo);
    echo '<link rel="canonical" href="' . esc_url($canonical) . '">' . "\n";
    if ($meta['indexable']) {
        echo '<link rel="alternate" hreflang="' . ($meta['lang'] === 'zh' ? 'zh-CN' : 'en') . '" href="' . esc_url($canonical) . '">' . "\n";
        $alternate = $catalog[$meta['alternate']] ?? null;
        if ($alternate && $alternate['indexable'] && luxureat_content_route_available($meta['alternate'])) {
            echo '<link rel="alternate" hreflang="' . ($alternate['lang'] === 'zh' ? 'zh-CN' : 'en') . '" href="' . esc_url(luxureat_seo_canonical(get_post($alternate['native_id']), $meta['alternate'])) . '">' . "\n";
        }
    }
    $content_type = isset($meta['contentType']) ? $meta['contentType'] : $meta['type'];
    $is_article = in_array($meta['type'], array('Article', 'NewsArticle'), true);
    $og_type = $is_article ? 'article' : ($content_type === 'Product' ? 'product' : 'website');
    echo '<meta property="og:type" content="' . esc_attr($og_type) . '">' . "\n";
    echo '<meta property="og:site_name" content="' . esc_attr($site_name) . '">' . "\n";
    echo '<meta property="og:locale" content="' . esc_attr($meta['lang'] === 'zh' ? 'zh_CN' : 'en_US') . '">' . "\n";
    echo '<meta property="og:title" content="' . esc_attr(luxureat_seo_text($post, '_yoast_wpseo_opengraph-title', $meta['title'])) . '">' . "\n";
    echo '<meta property="og:description" content="' . esc_attr(luxureat_seo_text($post, '_yoast_wpseo_opengraph-description', $meta['description'])) . '">' . "\n";
    echo '<meta property="og:url" content="' . esc_url($canonical) . '">' . "\n";
    if ($image !== '') echo '<meta property="og:image" content="' . esc_url($image) . '">' . "\n";
    echo '<meta name="twitter:card" content="summary_large_image">' . "\n";
    echo '<meta name="twitter:title" content="' . esc_attr(luxureat_seo_text($post, '_yoast_wpseo_twitter-title', $meta['title'])) . '">' . "\n";
    echo '<meta name="twitter:description" content="' . esc_attr(luxureat_seo_text($post, '_yoast_wpseo_twitter-description', $meta['description'])) . '">' . "\n";
    if ($twitter_image !== '') echo '<meta name="twitter:image" content="' . esc_url($twitter_image) . '">' . "\n";
    $schema = array(
        '@context' => 'https://schema.org',
        '@type' => $content_type,
        'name' => $meta['title'],
        'headline' => $is_article ? $meta['title'] : null,
        'description' => $meta['description'],
        'keywords' => ($is_article || $meta['type'] === 'Recipe') && isset($meta['keywords']) ? $meta['keywords'] : null,
        'url' => $canonical,
        'image' => $image !== '' ? $image : null,
        'inLanguage' => $content_type === 'Product' ? null : ($meta['lang'] === 'zh' ? 'zh-CN' : 'en'),
        'isPartOf' => $content_type === 'Product' ? null : array('@type' => 'WebSite', 'name' => $site_name, 'url' => luxureat_static_url('zh')),
        'sku' => $content_type === 'Product' ? $meta['sku'] : null,
        'brand' => $content_type === 'Product' ? array('@type' => 'Brand', 'name' => $meta['brand']) : null,
        'category' => in_array($content_type, array('Product', 'Recipe'), true) ? $meta['category'] : null,
        'startDate' => $meta['type'] === 'Event' ? $meta['startDate'] : null,
        'endDate' => $meta['type'] === 'Event' ? $meta['endDate'] : null,
        'eventStatus' => $meta['type'] === 'Event' ? 'https://schema.org/EventScheduled' : null,
        'eventAttendanceMode' => $meta['type'] === 'Event' ? 'https://schema.org/OfflineEventAttendanceMode' : null,
        'location' => $meta['type'] === 'Event' ? array('@type' => 'Place', 'name' => $meta['location'], 'address' => array('@type' => 'PostalAddress', 'name' => $meta['location'], 'addressLocality' => $meta['city'], 'addressCountry' => $meta['country'])) : null,
        'organizer' => $meta['type'] === 'Event' ? array('@type' => 'Organization', 'name' => 'LuxurEat', 'url' => luxureat_static_url('zh')) : null,
        'totalTime' => $meta['type'] === 'Recipe' && $meta['totalTime'] ? $meta['totalTime'] : null,
        'recipeYield' => $meta['type'] === 'Recipe' ? $meta['yield'] : null,
        'recipeIngredient' => $meta['type'] === 'Recipe' ? $meta['ingredients'] : null,
        'recipeInstructions' => $meta['type'] === 'Recipe' ? array_map(function ($step) { return array('@type' => 'HowToStep', 'text' => $step); }, $meta['instructions']) : null,
        'nutrition' => $meta['type'] === 'Recipe' && $meta['nutrition'] ? array('@type' => 'NutritionInformation', 'description' => $meta['nutrition']) : null,
        'author' => $meta['type'] === 'Recipe' || $is_article ? array('@type' => 'Organization', 'name' => isset($meta['author']) ? $meta['author'] : $publisher['name'], 'url' => luxureat_static_url('zh')) : null,
        'datePublished' => $is_article && !empty($meta['datePublished']) ? $meta['datePublished'] : null,
        'dateModified' => $is_article && !empty($meta['datePublished']) ? ($meta['dateModified'] ?? $meta['datePublished']) : null,
        'publisher' => $is_article || $content_type === 'WebPage' ? $publisher : null,
    );
    $schema = array_filter($schema, function ($value) { return $value !== null; });
    echo '<script type="application/ld+json">' . wp_json_encode($schema, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) . '</script>' . "\n";
    if ($route === 'zh') {
        echo '<script type="application/ld+json">' . wp_json_encode(array('@context' => 'https://schema.org', '@type' => 'WebSite', 'name' => $site_name, 'url' => luxureat_static_url('zh')), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) . '</script>' . "\n";
    }
    $parent_slugs = array('Article' => 'blog', 'NewsArticle' => 'brand', 'Product' => 'product', 'Event' => 'brand', 'Recipe' => 'recipe');
    if (isset($parent_slugs[$content_type])) {
        $is_zh = $meta['lang'] === 'zh';
        $parent_route = ($is_zh ? 'zh/' : 'en/') . $parent_slugs[$content_type];
        $parent_names = array(
            'Article' => $is_zh ? '知识博客' : 'Knowledge Blog',
            'NewsArticle' => $is_zh ? '品牌新闻' : 'Brand News',
            'Product' => $is_zh ? '我们的产品' : 'Products',
            'Event' => $is_zh ? '品牌新闻' : 'Brand News',
            'Recipe' => $is_zh ? '食谱艺术' : 'Recipes',
        );
        $breadcrumb = array(
            '@context' => 'https://schema.org',
            '@type' => 'BreadcrumbList',
            'itemListElement' => array(
                array('@type' => 'ListItem', 'position' => 1, 'name' => $is_zh ? '首页' : 'Home', 'item' => luxureat_static_url($is_zh ? 'zh' : 'en')),
                array('@type' => 'ListItem', 'position' => 2, 'name' => $parent_names[$content_type], 'item' => luxureat_static_url($parent_route)),
                array('@type' => 'ListItem', 'position' => 3, 'name' => preg_replace('/ \\| LuxurEat$/', '', $meta['title']), 'item' => $canonical),
            ),
        );
        echo '<script type="application/ld+json">' . wp_json_encode($breadcrumb, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) . '</script>' . "\n";
    }
}
remove_action('wp_head', 'rel_canonical');
add_action('wp_head', 'luxureat_static_seo_head', 1);

function luxureat_static_assets() {
    $theme_dir = get_template_directory();
    $theme_uri = get_template_directory_uri();
    $path = luxureat_static_current_path();
    $path = $path === '' ? 'zh' : $path;
    $aliases = luxureat_static_aliases();
    $path = isset($aliases[$path]) ? $aliases[$path] : $path;

    wp_enqueue_style(
        'luxureat-integration',
        $theme_uri . '/integration.css',
        array(),
        filemtime($theme_dir . '/integration.css')
    );
    if (preg_match('~^(?:blog|zh/blog|en/blog)/~', $path)) {
        wp_enqueue_style('luxureat-reader-share', $theme_uri . '/assets/css/reader-share.css', array('luxureat-integration'), filemtime($theme_dir . '/assets/css/reader-share.css'));
    }

    $catalog = array(
${catalog}
    );
    $assets_by_path = array(
${byPath}
    );

    foreach (isset($assets_by_path[$path]) ? $assets_by_path[$path] : array('image-variants', 'core', 'content-links') as $handle) {
        if (!isset($catalog[$handle])) {
            continue;
        }
        if ($handle === 'brand-data') { wp_register_script('luxureat-brand-data', false, array(), null, true); wp_enqueue_script('luxureat-brand-data'); continue; }
        if ($handle === 'event-data') {
            wp_register_script('luxureat-event-utils', $theme_uri . '/assets/js/event-utils.js', array(), filemtime($theme_dir . '/assets/js/event-utils.js'), true);
            wp_register_script('luxureat-event-data', false, array('luxureat-event-utils'), null, true);
            wp_enqueue_script('luxureat-event-data');
            wp_add_inline_script('luxureat-event-data', 'window.LUXUREAT_EVENT_DATA = ' . wp_json_encode(luxureat_event_data(strpos($path, 'en') === 0 ? 'en' : 'zh'), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) . ';');
            continue;
        }
        if ($handle === 'product-data') {
            wp_register_script('luxureat-product-data', false, array(), null, true);
            wp_enqueue_script('luxureat-product-data');
            wp_add_inline_script('luxureat-product-data', 'window.LUXUREAT_PRODUCT_DATA = ' . wp_json_encode(luxureat_product_data(strpos($path, 'en') === 0 ? 'en' : 'zh'), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) . ';');
            continue;
        }
        if ($handle === 'brand-news-data') {
            wp_register_script('luxureat-brand-news-data', false, array(), null, true);
            wp_enqueue_script('luxureat-brand-news-data');
            wp_add_inline_script('luxureat-brand-news-data', 'window.LUXUREAT_BRAND_NEWS = ' . wp_json_encode(luxureat_news_data(strpos($path, 'en') === 0 ? 'en' : 'zh'), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) . ';');
            continue;
        }
        if ($handle === 'gallery-data') {
            wp_register_script('luxureat-gallery-data', false, array(), null, true);
            wp_enqueue_script('luxureat-gallery-data');
            wp_add_inline_script('luxureat-gallery-data', 'window.LUXUREAT_GALLERY_DATA = ' . wp_json_encode(luxureat_gallery_data(strpos($path, 'en') === 0 ? 'en' : 'zh'), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) . ';');
            continue;
        }
        if ($handle === 'journal-data') {
            wp_register_script('luxureat-journal-data', false, array(), null, true);
            wp_enqueue_script('luxureat-journal-data');
            $language = strpos($path, 'en') === 0 ? 'en' : 'zh';
            $articles = array_merge((array) luxureat_story_data($language)['articles'], (array) luxureat_recipe_data($language)['articles']);
            wp_add_inline_script('luxureat-journal-data', 'window.LUXUREAT_ARTICLE_DATA = {articles:' . wp_json_encode((object) $articles, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) . '};');
            continue;
        }
        if ($handle === 'academy-index') {
            wp_register_script('luxureat-academy-index', false, array(), null, true);
            wp_enqueue_script('luxureat-academy-index');
            $academy = luxureat_academy_data(strpos($path, 'en') === 0 ? 'en' : 'zh');
            wp_add_inline_script('luxureat-academy-index', 'window.LUXUREAT_ACADEMY_DATA = ' . wp_json_encode($academy, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) . '; window.LUXUREAT_ARTICLE_DATA = window.LUXUREAT_ARTICLE_DATA || {articles:{}}; Object.assign(window.LUXUREAT_ARTICLE_DATA.articles, window.LUXUREAT_ACADEMY_DATA.articles);');
            continue;
        }
        $script = $catalog[$handle];
        $source = $theme_dir . '/' . $script['src'];
        if (!is_file($source)) {
            continue;
        }
        $dependencies = array_map(function ($dependency) {
            return 'luxureat-' . $dependency;
        }, $script['dependencies']);
        wp_enqueue_script(
            'luxureat-' . $handle,
            $theme_uri . '/' . $script['src'],
            $dependencies,
            filemtime($source),
            true
        );
        $cms_kinds = array( 'academy-index' => 'blog', 'gallery-data' => 'gallery', 'brand-news-data' => 'news');
        if (isset($cms_kinds[$handle])) {
            $kind = $cms_kinds[$handle];
            wp_add_inline_script('luxureat-' . $handle,
                'window.LUXUREAT_CMS = window.LUXUREAT_CMS || {}; window.LUXUREAT_CMS[' . wp_json_encode($kind) . '] = ' . wp_json_encode(luxureat_cms_payload($kind, strpos($path, 'en') === 0 ? 'en' : 'zh'), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) . ';',
                'after');
        }
        if (in_array($handle, array('journal', 'core'), true)) {
            wp_add_inline_script('luxureat-' . $handle, 'window.LUXUREAT_WP_RECIPE_INDEX = ' . wp_json_encode(rest_url('luxureat/v1/recipes/' . (strpos($path, 'en') === 0 ? 'en' : 'zh'))) . ';', 'before');
        }
        if ($handle === 'core') wp_add_inline_script('luxureat-core', 'window.LUXUREAT_SHARED = ' . wp_json_encode(luxureat_shared_payload(strpos($path, 'en') === 0 ? 'en' : 'zh'), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) . ';', 'before');
        if ($handle === 'search') {
            wp_add_inline_script('luxureat-search', 'window.LUXUREAT_WP_SEARCH = ' . wp_json_encode(rest_url('luxureat/v1/search/' . (strpos($path, 'en') === 0 ? 'en' : 'zh'))) . ';', 'before');
        }
        if (in_array($handle, array('academy', 'journal', 'products', 'core'), true)) {
            wp_add_inline_script('luxureat-' . $handle, 'window.LUXUREAT_WP_CONTENT = ' . wp_json_encode(rest_url('luxureat/v1/content/')) . ';', 'before');
        }
        if ($handle === 'core') {
            wp_localize_script('luxureat-core', 'LuxureatNewsletter', array(
                'ajaxUrl' => admin_url('admin-ajax.php'),
                'nonce' => wp_create_nonce('luxureat_newsletter'),
                'botChallenge' => luxureat_static_bot_challenge(),
            ));
        }
        if ($handle === 'brand' && in_array($path, array('zh/contact', 'en/contact', 'zh/cooperation', 'en/cooperation'), true)) {
            wp_localize_script('luxureat-brand', 'LuxureatContact', array(
                'ajaxUrl' => admin_url('admin-ajax.php'),
                'nonce' => wp_create_nonce('luxureat_contact'),
            ));
        }
    }
}
add_action('wp_enqueue_scripts', 'luxureat_static_assets');
// Use ordinary document navigation while investigating refresh-only blank pages.
add_filter('wp_speculation_rules_configuration', '__return_null');

function luxureat_static_trim_plugin_assets() {
    $path = luxureat_static_current_path();
    $aliases = luxureat_static_aliases();
    $path = isset($aliases[$path]) ? $aliases[$path] : ($path === '' ? 'zh' : $path);
    if (!isset(luxureat_static_routes()[$path])) {
        return;
    }

    foreach (array('woocommerce-layout', 'woocommerce-smallscreen', 'woocommerce-general', 'wc-blocks-style') as $handle) {
        wp_dequeue_style($handle);
    }
    foreach (array(
        'wc-jquery-blockui', 'wc-add-to-cart', 'wc-js-cookie', 'woocommerce',
        'woocommerce-analytics', 'woocommerce-analytics-client', 'sourcebuster-js',
        'wc-order-attribution', 'googlesitekit-events-provider-woocommerce',
        'jetpack-stats', 'jquery', 'jquery-core', 'jquery-migrate'
    ) as $handle) {
        wp_dequeue_script($handle);
    }
}
add_action('wp_enqueue_scripts', 'luxureat_static_trim_plugin_assets', 999);
add_action('wp_print_styles', 'luxureat_static_trim_plugin_assets', PHP_INT_MAX);
remove_action('wp_head', 'print_emoji_detection_script', 7);
remove_action('wp_print_styles', 'print_emoji_styles');
remove_action('wp_enqueue_scripts', 'wp_enqueue_emoji_styles');
add_filter('emoji_svg_url', '__return_false');

function luxureat_static_resource_hints($urls, $relation_type) {
    if ($relation_type !== 'preconnect') {
        return $urls;
    }
    return array_values(array_filter($urls, function ($url) {
        $href = is_array($url) && isset($url['href']) ? $url['href'] : $url;
        return !preg_match('#^(?:(?:https?:)?//)?[ic]0\\.wp\\.com/?$#i', (string) $href);
    }));
}
add_filter('wp_resource_hints', 'luxureat_static_resource_hints', PHP_INT_MAX, 2);

function luxureat_static_filter_plugin_style($html, $handle) {
    $path = luxureat_static_current_path();
    $aliases = luxureat_static_aliases();
    $path = isset($aliases[$path]) ? $aliases[$path] : ($path === '' ? 'zh' : $path);
    if (isset(luxureat_static_routes()[$path]) && in_array($handle, array('wc-blocks-style', 'woocommerce-inline'), true)) {
        return '';
    }
    return $html;
}
add_filter('style_loader_tag', 'luxureat_static_filter_plugin_style', PHP_INT_MAX, 2);

function luxureat_static_delay_analytics($tag, $handle, $src) {
    $path = luxureat_static_current_path();
    $aliases = luxureat_static_aliases();
    $path = isset($aliases[$path]) ? $aliases[$path] : ($path === '' ? 'zh' : $path);
    if ($handle === 'google_gtagjs' && isset(luxureat_static_routes()[$path])) {
        return '<script data-lux-analytics-src="' . esc_url($src) . '"></script>';
    }
    return $tag;
}
add_filter('script_loader_tag', 'luxureat_static_delay_analytics', PHP_INT_MAX, 3);

function luxureat_static_bot_challenge() {
    $payload = time() . '.' . wp_generate_password(16, false, false);
    return $payload . '.' . hash_hmac('sha256', $payload, wp_salt('nonce'));
}

function luxureat_static_verify_bot_challenge() {
    $token = isset($_POST['bot_challenge']) ? sanitize_text_field(wp_unslash($_POST['bot_challenge'])) : '';
    $nonce = isset($_POST['bot_nonce']) ? sanitize_text_field(wp_unslash($_POST['bot_nonce'])) : '';
    $proof = isset($_POST['bot_proof']) ? sanitize_text_field(wp_unslash($_POST['bot_proof'])) : '';
    $parts = explode('.', $token);
    if (
        count($parts) !== 3 ||
        !ctype_digit($parts[0]) ||
        abs(time() - (int) $parts[0]) > 15 * MINUTE_IN_SECONDS ||
        !hash_equals(hash_hmac('sha256', $parts[0] . '.' . $parts[1], wp_salt('nonce')), $parts[2]) ||
        !preg_match('/^[a-f0-9]{32}$/', $nonce) ||
        !ctype_digit($proof) ||
        (int) $proof > 1000000 ||
        substr(hash('sha256', $token . ':' . $nonce . ':' . $proof), 0, 3) !== '000'
    ) {
        return false;
    }

    $replay_key = 'lux_bot_' . hash('sha256', $token . ':' . $nonce . ':' . $proof);
    if (get_transient($replay_key)) {
        return false;
    }
    set_transient($replay_key, 1, 15 * MINUTE_IN_SECONDS);
    return true;
}




function luxureat_static_mailpoet_subscribe($email) {
    if (!class_exists('\\MailPoet\\API\\API')) {
        return new WP_Error('mailpoet_unavailable');
    }

    try {
        $api = \\MailPoet\\API\\API::MP('v1');
        $lists = array_values(array_filter($api->getLists(), function ($list) {
            return isset($list['type']) && $list['type'] === 'default' && empty($list['deleted_at']);
        }));
        if (!$lists) {
            return new WP_Error('mailpoet_list_missing');
        }

        $preferred = array_values(array_filter($lists, function ($list) {
            return stripos($list['name'], 'LuxurEat') !== false;
        }));
        $list_id = (int) ($preferred ? $preferred[0]['id'] : $lists[0]['id']);
        $options = array('send_confirmation_email' => true, 'schedule_welcome_email' => true);
        try {
            $subscriber = $api->getSubscriber($email);
            $already_subscribed = isset($subscriber['status']) && $subscriber['status'] === 'subscribed';
            $api->subscribeToLists($subscriber['id'], array($list_id), $options);
            if ($already_subscribed) {
                return 'already_subscribed';
            }
        } catch (\\MailPoet\\API\\MP\\v1\\APIException $error) {
            if ((int) $error->getCode() !== 4) {
                throw $error;
            }
            $api->addSubscriber(array('email' => $email), array($list_id), $options);
        }
        return 'confirmation_sent';
    } catch (\\Throwable $error) {
        return new WP_Error('mailpoet_failed');
    }
}

function luxureat_static_newsletter_ajax() {
    if (!isset($_POST['nonce']) || !wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['nonce'])), 'luxureat_newsletter')) {
        wp_send_json_error(array('message' => "请刷新页面后重试。\nPlease refresh the page and try again."), 403);
    }
    if (!empty($_POST['company']) || !luxureat_static_verify_bot_challenge()) {
        wp_send_json_error(array('message' => "安全验证失败，请刷新页面后重试。\nSecurity verification failed. Please refresh the page and try again."), 403);
    }
    $email = isset($_POST['email']) ? sanitize_email(wp_unslash($_POST['email'])) : '';
    if (!is_email($email)) {
        wp_send_json_error(array('message' => "请输入正确的邮箱格式。\nPlease enter a valid email address."), 400);
    }
    $remote_address = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : '';
    $rate_key = 'lux_newsletter_' . hash_hmac('sha256', strtolower($email) . '|' . $remote_address, wp_salt('nonce'));
    if (get_transient($rate_key)) {
        wp_send_json_error(array('message' => "确认邮件已经发送，请检查收件箱或垃圾邮件。\nA confirmation email has already been sent. Please check your inbox or spam folder."), 429);
    }
    $subscribed = luxureat_static_mailpoet_subscribe($email);
    if (is_wp_error($subscribed)) {
        wp_send_json_error(array('message' => "订阅失败，请稍后再试。\nSubscription failed. Please try again later."), 503);
    }
    set_transient($rate_key, '1', 10 * MINUTE_IN_SECONDS);
    wp_send_json_success(array('state' => 'confirmation_sent', 'message' => "如果该邮箱尚未订阅，确认邮件将会发送。请检查收件箱或垃圾邮件。\nIf this email is not already subscribed, a confirmation message will be sent. Please check your inbox or spam folder."));
}
add_action('wp_ajax_nopriv_luxureat_newsletter', 'luxureat_static_newsletter_ajax');
add_action('wp_ajax_luxureat_newsletter', 'luxureat_static_newsletter_ajax');


function luxureat_static_contact_ajax() {
    $is_zh = isset($_POST['lang']) && sanitize_key(wp_unslash($_POST['lang'])) === 'zh';
    $message = function ($zh, $en) use ($is_zh) { return $is_zh ? $zh : $en; };
    if (!isset($_POST['nonce']) || !wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['nonce'])), 'luxureat_contact')) {
        wp_send_json_error(array('message' => $message('请刷新页面后重试。', 'Please refresh the page and try again.')), 403);
    }
    if (!empty($_POST['website'])) {
        wp_send_json_error(array('message' => $message('安全验证失败，请刷新页面后重试。', 'Security verification failed. Please refresh the page and try again.')), 403);
    }

    $name = isset($_POST['name']) ? trim(sanitize_text_field(wp_unslash($_POST['name']))) : '';
    $company = isset($_POST['company']) ? trim(sanitize_text_field(wp_unslash($_POST['company']))) : '';
    $product_industry = isset($_POST['product_industry']) ? trim(sanitize_text_field(wp_unslash($_POST['product_industry']))) : '';
    $estimated_quantity = isset($_POST['estimated_quantity']) ? trim(sanitize_text_field(wp_unslash($_POST['estimated_quantity']))) : '';
    $delivery_market = isset($_POST['delivery_market']) ? trim(sanitize_text_field(wp_unslash($_POST['delivery_market']))) : '';
    $target_date = isset($_POST['target_date']) ? trim(sanitize_text_field(wp_unslash($_POST['target_date']))) : '';
    $is_b2b_quote = isset($_POST['form_context']) && sanitize_key(wp_unslash($_POST['form_context'])) === 'b2b_quote';
    $phone = isset($_POST['phone']) ? trim(sanitize_text_field(wp_unslash($_POST['phone']))) : '';
    $raw_email = isset($_POST['email']) ? trim((string) wp_unslash($_POST['email'])) : '';
    $email = sanitize_email($raw_email);
    $inquiry_type = isset($_POST['inquiry_type']) ? trim(sanitize_text_field(wp_unslash($_POST['inquiry_type']))) : '';
    $content = isset($_POST['message']) ? trim(sanitize_textarea_field(wp_unslash($_POST['message']))) : '';
    $inquiry_labels = array(
        '产品与采购咨询' => 'Richieste su prodotti e acquisti',
        '经销及渠道合作' => 'Distribuzione e partnership commerciali',
        '酒店餐饮与专业供应' => 'Fornitura per hotel, ristorazione e professionisti',
        '自有品牌与私人定制' => 'Private label e personalizzazione su misura',
        '企业礼赠与项目合作' => 'Regali aziendali e collaborazioni di progetto',
        '品牌、媒体合作' => 'Collaborazioni con brand e media',
        '其他' => 'Altro',
        'Product & Purchasing Enquiries' => 'Richieste su prodotti e acquisti',
        'Distribution & Channel Partnerships' => 'Distribuzione e partnership commerciali',
        'Hospitality, Catering & Professional Supply' => 'Fornitura per hotel, ristorazione e professionisti',
        'Private Label & Bespoke Customisation' => 'Private label e personalizzazione su misura',
        'Corporate Gifting & Project Partnerships' => 'Regali aziendali e collaborazioni di progetto',
        'Brand & Media Partnerships' => 'Collaborazioni con brand e media',
        'Other' => 'Altro',
    );
    if ($name === '' || ($raw_email === '' && $phone === '') || (!$is_b2b_quote && $content === '') || !isset($inquiry_labels[$inquiry_type])) {
        wp_send_json_error(array('message' => $message('请填写所有必填信息。', 'Please complete all required fields.')), 400);
    }
    if ($is_b2b_quote && $product_industry === '') {
        wp_send_json_error(array('message' => $message('请填写所有必填报价信息。', 'Please complete all required quote details.')), 400);
    }
    if (strlen($name) > 240 || strlen($company) > 360 || strlen($product_industry) > 360 || strlen($estimated_quantity) > 240 || strlen($delivery_market) > 360 || strlen($target_date) > 120 || strlen($phone) > 120 || strlen($content) > 12000 || ($raw_email !== '' && !is_email($email))) {
        wp_send_json_error(array('message' => $message('请检查所填信息后重试。', 'Please check the information and try again.')), 400);
    }

    $remote_address = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : '';
    $rate_key = 'lux_contact_' . hash_hmac('sha256', $remote_address, wp_salt('nonce'));
    if (get_transient($rate_key)) {
        wp_send_json_error(array('message' => $message('信息已提交，请稍后再试。', 'Your message was submitted. Please wait before trying again.')), 429);
    }

    $subject = $name . ' + ' . $inquiry_labels[$inquiry_type];
    $body = "Nome: " . $name . "\n"
        . "Azienda: " . ($company ?: 'Non fornito') . "\n"
        . "Prodotto / Settore: " . ($product_industry ?: 'Non fornito') . "\n"
        . ($is_b2b_quote ? "Quantità stimata: " . $estimated_quantity . "\n"
            . "Mercato di consegna: " . $delivery_market . "\n"
            . "Data di consegna desiderata: " . ($target_date ?: 'Non fornito') . "\n" : '')
        . "Telefono / WeChat: " . ($phone ?: 'Non fornito') . "\n"
        . "E-mail: " . ($email ?: 'Non fornito') . "\n\n"
        . "Messaggio:\n" . $content;
    $headers = $email !== '' ? array('Reply-To: ' . $name . ' <' . $email . '>') : array();
    if (!wp_mail('roberto@ugolinigroup.com', $subject, $body, $headers)) {
        wp_send_json_error(array('message' => $message('暂时无法发送，请稍后再试。', 'Your message could not be sent. Please try again later.')), 500);
    }
    set_transient($rate_key, 1, 30);
    wp_send_json_success(array('message' => $message('信息已发送，我们会尽快与您联系。', 'Your message has been sent. We will be in touch soon.')));
}
add_action('wp_ajax_nopriv_luxureat_contact', 'luxureat_static_contact_ajax');
add_action('wp_ajax_luxureat_contact', 'luxureat_static_contact_ajax');



function luxureat_static_defer_scripts($tag, $handle) {
    if (strpos($handle, 'luxureat-') !== 0) {
        return $tag;
    }
    $scripts = new WP_HTML_Tag_Processor($tag);
    while ($scripts->next_tag('SCRIPT')) {
        if ($scripts->get_attribute('src') !== null && $scripts->get_attribute('defer') === null) $scripts->set_attribute('defer', true);
    }
    return $scripts->get_updated_html();
}
add_filter('script_loader_tag', 'luxureat_static_defer_scripts', 10, 2);

function luxureat_static_cache_headers($headers) {
    $headers['Content-Security-Policy'] = "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; upgrade-insecure-requests";
    $headers['Content-Security-Policy-Report-Only'] = "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.google-analytics.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.openstreetmap.org https://*.wp.com; font-src 'self' data:; connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://*.wp.com; frame-src 'self' https://trufflebar.com https://*.google.com; media-src 'self'; upgrade-insecure-requests";
    $headers['X-Frame-Options'] = 'SAMEORIGIN';
    $headers['X-Content-Type-Options'] = 'nosniff';
    $headers['Referrer-Policy'] = 'strict-origin-when-cross-origin';
    $headers['Permissions-Policy'] = 'camera=(), microphone=(), geolocation=()';
    $headers['Cross-Origin-Opener-Policy'] = 'same-origin-allow-popups';
    if (!is_admin() && !is_user_logged_in()) {
        $headers['Cache-Control'] = 'public, max-age=300, stale-while-revalidate=300';
    }

    return $headers;
}
add_filter('wp_headers', 'luxureat_static_cache_headers');

function luxureat_static_hide_server_version() {
    header_remove('X-Powered-By');
    if (!is_admin() && !is_user_logged_in()) {
        header('Cache-Control: public, max-age=300, s-maxage=300, stale-while-revalidate=300', true);
    }
}
add_action('send_headers', 'luxureat_static_hide_server_version', PHP_INT_MAX);
remove_action('wp_head', 'wp_generator');
remove_action('wp_head', 'rsd_link');
add_filter('the_generator', '__return_empty_string');

function luxureat_static_remove_xmlrpc_pingbacks($methods) {
    foreach (array('pingback.ping', 'pingback.extensions.getPingbacks') as $method) {
        unset($methods[$method]);
    }
    return $methods;
}
add_filter('xmlrpc_methods', 'luxureat_static_remove_xmlrpc_pingbacks', 999);

function luxureat_static_restrict_xmlrpc_request() {
    if (defined('XMLRPC_REQUEST') && XMLRPC_REQUEST && (!isset($_GET['for']) || $_GET['for'] !== 'jetpack')) {
        status_header(403);
        nocache_headers();
        exit('XML-RPC is available only for Jetpack.');
    }
}
add_action('init', 'luxureat_static_restrict_xmlrpc_request', 0);

function luxureat_static_cookie_samesite_headers() {
    $cookies = array_values(array_filter(headers_list(), function ($header) {
        return stripos($header, 'Set-Cookie:') === 0;
    }));
    if (!$cookies) {
        return;
    }

    header_remove('Set-Cookie');
    foreach ($cookies as $cookie) {
        if (
            stripos($cookie, 'Set-Cookie: wordpress_') === 0 &&
            stripos($cookie, 'samesite=') === false
        ) {
            $cookie .= '; SameSite=Lax';
        }
        header($cookie, false);
    }
}

function luxureat_static_register_cookie_header_callback() {
    if (function_exists('header_register_callback')) {
        header_register_callback('luxureat_static_cookie_samesite_headers');
    }
}
add_action('init', 'luxureat_static_register_cookie_header_callback', 0);

function luxureat_static_register_routes() {
    foreach (array_keys(luxureat_static_routes()) as $route) {
        add_rewrite_rule('^' . preg_quote($route, '/') . '/?$', 'index.php?luxureat_path=' . $route, 'top');
    }

    foreach (array_keys(luxureat_static_aliases()) as $alias) {
        add_rewrite_rule('^' . preg_quote($alias, '/') . '/?$', 'index.php?luxureat_path=' . $alias, 'top');
    }

    add_rewrite_rule('^$', 'index.php?luxureat_path=__home', 'top');
}
add_action('init', 'luxureat_static_register_routes');

function luxureat_static_query_vars($vars) {
    $vars[] = 'luxureat_path';
    return $vars;
}
add_filter('query_vars', 'luxureat_static_query_vars');

function luxureat_static_template_include($template) {
    $path = luxureat_static_current_path();
    $routes = luxureat_static_routes();
    $aliases = luxureat_static_aliases();

    if ($path === '' || $path === '__home' || isset($routes[$path]) || isset($aliases[$path])) {
        return get_template_directory() . '/index.php';
    }

    return $template;
}
add_filter('template_include', 'luxureat_static_template_include');

function luxureat_static_flush_rewrites() {
    luxureat_static_register_routes();
    flush_rewrite_rules();
}
add_action('after_switch_theme', 'luxureat_static_flush_rewrites');
add_action('switch_theme', 'flush_rewrite_rules');

function luxureat_static_refresh_changed_routes() {
    $route_version = md5(wp_json_encode(array(luxureat_static_routes(), luxureat_static_aliases(), '${escapePhpString(buildIdentifier)}')));
    if (get_option('luxureat_static_route_version') === $route_version) {
        return;
    }
    flush_rewrite_rules(false);
    if (function_exists('wp_cache_clear_cache')) {
        wp_cache_clear_cache();
    }
    if (function_exists('opcache_invalidate')) {
        opcache_invalidate(get_template_directory() . '/pages/zh/index.php', true);
        opcache_invalidate(get_template_directory() . '/pages/en/index.php', true);
    }
    do_action('litespeed_purge_all');
    update_option('luxureat_static_route_version', $route_version, false);
}
add_action('init', 'luxureat_static_refresh_changed_routes', 20);
`;
}

function indexPhp() {
  return `<?php
if (!defined('ABSPATH')) {
    exit;
}

$routes = require get_template_directory() . '/routes.php';
$path = luxureat_static_current_path();
$request_path = $path;
$aliases = luxureat_static_aliases();

if ($path === '' || $path === '__home') {
    $path = 'zh';
}

if (isset($aliases[$path])) {
    $target_path = $aliases[$path];
    $pretty_paths = luxureat_static_pretty_paths();
    $canonical_request_path = isset($pretty_paths[$target_path]) ? trim($pretty_paths[$target_path], '/') : '';

    if ($canonical_request_path === $path) {
        $path = $target_path;
    } else {
        wp_safe_redirect(luxureat_static_url($target_path), 301);
        exit;
    }
}

if ($request_path === $path && isset($routes[$path])) {
    $pretty_paths = luxureat_static_pretty_paths();
    $canonical_request_path = isset($pretty_paths[$path]) ? trim($pretty_paths[$path], '/') : $path;
    if ($canonical_request_path !== $request_path) {
        wp_safe_redirect(luxureat_static_url($path), 301);
        exit;
    }
}

if (!isset($routes[$path])) {
    status_header(404);
    nocache_headers();
    ?><!doctype html>
<html <?php language_attributes(); ?>>
<head>
    <meta charset="<?php bloginfo('charset'); ?>">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?php esc_html_e('Page not found', 'luxureat-static'); ?></title>
    <?php wp_head(); ?>
</head>
<body style="margin:0;background:#101010;color:#e5e2e1;font-family:Spectral;display:grid;min-height:100vh;place-items:center;text-align:center;padding:24px;">
    <main>
        <p style="color:#9df5ec;letter-spacing:.2em;text-transform:uppercase;font-size:12px;">LuxurEat</p>
        <h1 style="font-family:'Nyght Serif';font-weight:400;"><?php esc_html_e('Page not found', 'luxureat-static'); ?></h1>
        <p><a style="color:#e9c349;" href="<?php echo esc_url(luxureat_static_url('zh')); ?>"><?php esc_html_e('Return to home', 'luxureat-static'); ?></a></p>
    </main>
    <?php wp_footer(); ?>
</body>
</html><?php
    exit;
}

if (!luxureat_content_route_available($path) && !luxureat_migration_is_preview($path)) {
    if (!defined('DONOTCACHEPAGE')) define('DONOTCACHEPAGE', true);
    status_header(404);
    nocache_headers();
    header('X-Robots-Tag: noindex, nofollow', true);
} else {
    status_header(200);
}
include get_template_directory() . '/' . $routes[$path];
`;
}

function pagePhp() {
  return `<?php
if (!defined('ABSPATH')) {
    exit;
}

status_header(200);
$page_language = determine_locale() === 'en_US' ? 'en' : 'zh';
$is_zh_page = $page_language === 'zh';
?><!doctype html>
<html <?php language_attributes(); ?>>
<head>
    <meta charset="<?php bloginfo('charset'); ?>">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?php echo esc_html(wp_get_document_title()); ?></title>
    <?php wp_head(); ?>
</head>
<body <?php body_class('lux-wp-page-shell'); ?>>
<?php wp_body_open(); ?>
<header class="lux-wp-page-header">
    <a class="lux-wp-page-brand" href="<?php echo esc_url(home_url('/')); ?>">
        <img src="<?php echo esc_url(luxureat_shared_logo_url($page_language)); ?>" alt="LuxurEat">
        <span>LuxurEat <i aria-hidden="true">｜</i> <small>露意膳</small></span>
    </a>
    <nav class="lux-wp-page-actions" aria-label="<?php echo esc_attr($is_zh_page ? '页面导航' : 'Page navigation'); ?>">
        <a class="lux-wp-page-home" href="<?php echo esc_url(home_url('/')); ?>"><?php echo esc_html($is_zh_page ? '返回首页' : 'Return to home'); ?></a>
    </nav>
</header>
<main class="lux-wp-page-main">
<?php while (have_posts()) : the_post(); ?>
    <header class="lux-wp-page-title">
        <h1><?php echo esc_html(get_the_title()); ?></h1>
    </header>
    <div class="lux-wp-page-content"><?php the_content(); ?></div>
<?php endwhile; ?>
</main>
<?php wp_footer(); ?>
</body>
</html>
`;
}

function readme() {
  return `# LuxurEat Static WordPress Theme

This package wraps the static bilingual LuxurEat website source from https://github.com/errpenk/luxureat-website-source as a WordPress theme.

## Install

1. Upload \`luxureat-static-theme.zip\` in WordPress: Appearance -> Themes -> Add New -> Upload Theme.
2. Activate **LuxurEat Static**.
3. Open Settings -> Permalinks once and save if routes do not appear immediately.

## Routes

- \`/\` serves the Chinese home page.
- Default Chinese routes use root-level pretty URLs such as \`/product/\`, \`/recipe/\`, and \`/contact/\`.
- English routes use \`/en/\`, \`/en/product/\`, and the rest of the \`/en/.../\` namespace.

## Notes

- The current version prioritizes visual fidelity and static routing.
- Local assets and domain scripts are loaded through WordPress theme APIs.
- Products, events, journal, and brand content each have dedicated data, script, and media locations under \`assets/\`.
`;
}

async function build() {
  ensureSource();
  const articleImageDimensions = await buildArticleImageDimensions();

  fs.rmSync(themeDir, { recursive: true, force: true });
  fs.rmSync(zipFile, { force: true });
  mkdirp(themeDir);

  fs.copyFileSync(path.join(sourceDir, 'integration.css'), path.join(themeDir, 'integration.css'));
  fs.copyFileSync(path.join(sourceDir, '.htaccess'), path.join(themeDir, '.htaccess'));
  fs.copyFileSync(path.join(sourceDir, 'robots.txt'), path.join(themeDir, 'robots.txt'));
  fs.copyFileSync(path.join(sourceDir, 'llms.txt'), path.join(themeDir, 'llms.txt'));
  mkdirp(path.join(themeDir, '.well-known'));
  fs.copyFileSync(path.join(sourceDir, '.well-known/ard.json'), path.join(themeDir, '.well-known/ard.json'));
  fs.copyFileSync(path.join(sourceDir, 'google053137c136af2773.html'), path.join(themeDir, 'google053137c136af2773.html'));
  fs.copyFileSync(path.join(sourceDir, 'sogousiteverification.txt'), path.join(themeDir, 'sogousiteverification.txt'));
  execFileSync(process.execPath, [path.join(sourceDir, 'tools/generate-sitemap.mjs'), path.join(themeDir, 'sitemap.xml')]);
  copyDir(path.join(sourceDir, 'assets'), path.join(themeDir, 'assets'));
  const leafletTargetDir = path.join(themeDir, 'assets', 'vendor', 'leaflet');
  mkdirp(leafletTargetDir);
  fs.copyFileSync(path.join(leafletDistDir, 'leaflet.css'), path.join(leafletTargetDir, 'leaflet.css'));
  fs.copyFileSync(path.join(leafletDistDir, 'leaflet.js'), path.join(leafletTargetDir, 'leaflet.js'));
  copyDir(path.join(leafletDistDir, 'images'), path.join(leafletTargetDir, 'images'));

  const screenshotSource = path.join(sourceDir, 'qa/zh-home-desktop.png');
  await sharp(fs.existsSync(screenshotSource) ? screenshotSource : path.join(sourceDir, 'assets/media/brand/luxureat-logo.png'))
    .resize({ width: 1200, height: 900, fit: 'cover' })
    .png({ compressionLevel: 9, palette: true, quality: 85 })
    .toFile(path.join(themeDir, 'screenshot.png'));

  write(path.join(themeDir, 'style.css'), styleCss());
  write(path.join(themeDir, 'functions.php'), functionsPhp());
  const seoImage = 'media/brand/home-hero-truffle-poster.webp';
  const seoImageHash = crypto.createHash('sha256').update(fs.readFileSync(path.join(sourceDir, 'assets', seoImage))).digest('hex');
  write(path.join(themeDir, 'seo-seed-manifest.php'), `<?php\nreturn array('records' => array(\n${buildSeoCatalogPhp()}\n), 'image' => array('sha256' => '${seoImageHash}'));\n`);
  const blogPresentationFields = ['lang', 'slug', 'topic', 'topicLabel', 'artClass', 'eyebrow', 'meta', 'archive', 'asideSummary', 'relatedSlugs', 'related', 'column', 'wideCover', 'keyword'];
  write(path.join(themeDir, 'blog-presentation-manifest.json'), JSON.stringify(articleInputs.map(article => ({ kind: 'blog', id: `${article.lang}-academy-${article.slug}`, lang: article.lang, data: { ...Object.fromEntries(blogPresentationFields.filter(key => article[key] !== undefined).map(key => [key, article[key]])), sourceOrder: academyInputs.order.indexOf(article.slug) } }))));
  fs.copyFileSync(path.join(sourceDir, 'scripts/templates/content-preparation.php'), path.join(themeDir, 'content-preparation.php'));
  fs.cpSync(path.join(sourceDir, 'scripts/templates/content-preparation'), path.join(themeDir, 'content-preparation'), {recursive:true});
  fs.copyFileSync(path.join(sourceDir, 'scripts/templates/page-migration.php'), path.join(themeDir, 'page-migration.php'));
  fs.copyFileSync(path.join(sourceDir, 'scripts/templates/news-migration.php'), path.join(themeDir, 'news-migration.php'));
  const newsManifest = brandNewsInputs.map((item) => {
    const mediaPath = (url) => String(url || '').split('/assets/')[1]?.split('?')[0] || '';
    const renderMedia = (entry) => entry.type === 'video'
      ? `<figure class="lux-brand-news-media is-video"><video controls playsinline preload="metadata" poster="__LUX_MEDIA__${mediaPath(item.videoPoster || item.cardImage)}"><source src="__LUX_MEDIA__${mediaPath(item.video)}" type="video/mp4"></video></figure>`
      : `<figure class="lux-brand-news-media"><img src="__LUX_MEDIA__${mediaPath(entry.src)}" alt="${escapeHtml(entry.alt?.[item.lang] || item.article.title)}" loading="lazy">${entry.sourceUrl ? `<figcaption>${item.lang === 'zh' ? '图片来源：' : 'Image source: '}<a href="${escapeHtml(entry.sourceUrl)}" target="_blank" rel="noopener">${escapeHtml(entry.sourceName?.[item.lang] || entry.sourceUrl)}</a></figcaption>` : ''}</figure>`;
    const body = `${renderArticleContent(item.article.opening || [])}${(item.article.sections || []).map(([heading, paragraphs, media = []]) => `<section class="lux-reader-section"><h2>${escapeHtml(heading)}</h2>${renderArticleContent(paragraphs)}${media.map(renderMedia).join('')}</section>`).join('')}${item.article.sourceUrl ? `<p><a href="${escapeHtml(item.article.sourceUrl)}" target="_blank" rel="noopener">${escapeHtml(item.article.source || item.article.sourceUrl)}</a></p>` : ''}${(item.relatedLinks || []).map((link) => `<p><a href="${escapeHtml(link[`${item.lang}Href`])}">${escapeHtml(link[item.lang])}</a></p>`).join('')}${(item.documents || []).map((document) => `<p><a href="__LUX_MEDIA__${document.path}" target="_blank" rel="noopener">${escapeHtml(document[item.lang])}</a></p>`).join('')}`;
    return { id: item.id, lang: item.lang, date: item.date, title: item.article.title, intro: item.article.intro, category: item.article.category, seoTitle: item.article.seoTitle, metaDescription: item.article.metaDescription, focusKeyword: item.article.focusKeyword, route: brandNewsRoute(item), cover: mediaPath(item.cardImage), body };
  });
  write(path.join(themeDir, 'news-manifest.json'), JSON.stringify(newsManifest));
  write(path.join(themeDir, 'news-presentation-manifest.json'), JSON.stringify(brandNewsInputs.map((item, index) => ({
    kind: 'news', id: item.id, lang: item.lang, data: {
      sourceOrder: Math.floor(index / 2), author: item.article.author || '', source: item.article.source || '', sourceUrl: item.article.sourceUrl || '',
      eventId: item.eventId || '', relatedNewsId: item.relatedNewsId || '',
      ...(['truffelixir-sweet-world', 'tincaviar-original-tins', 'fuyuan-sturgeon-caviar-origin'].includes(item.id) ? {displayIntro: item.article.intro} : {}),
      ...(item.id === 'truffelixir-sweet-world' && item.lang === 'zh' ? {displayDate: item.article.date} : {}),
    },
  }))));
  fs.copyFileSync(path.join(sourceDir, 'scripts/templates/catalog-sync.php'), path.join(themeDir, 'catalog-sync.php'));
  fs.copyFileSync(path.join(sourceDir, 'scripts/templates/content-seed.php'), path.join(themeDir, 'content-seed.php'));
  fs.copyFileSync(path.join(sourceDir, 'scripts/templates/content-runtime.php'), path.join(themeDir, 'content-runtime.php'));
  for (const name of ['product-detail.php', 'product-editor.php', 'recipe-runtime.php', 'recipe-editor.php', 'event-runtime.php', 'event-editor.php', 'story-runtime.php', 'story-editor.php', 'page-media.php', 'page-background.php', 'shared-content.php', 'collection-pages.php', 'native-seo.php', 'legacy-media.php']) fs.copyFileSync(path.join(sourceDir, 'scripts/templates', name), path.join(themeDir, name));
  for (const name of ['product-presentation-manifest.json', 'recipe-presentation-manifest.json', 'page-media-manifest.json', 'page-background-manifest.json', 'shared-content-manifest.json', 'collection-pages-manifest.json']) fs.copyFileSync(path.join(sourceDir, 'scripts/templates', name), path.join(themeDir, name));
  const backgrounds = JSON.parse(fs.readFileSync(path.join(sourceDir, 'scripts/templates/page-background-manifest.json'), 'utf8'));
  const backgroundCssFile = path.join(themeDir, 'assets/css/market-services.css');
  let backgroundCss = fs.readFileSync(backgroundCssFile, 'utf8');
  for (const [role, asset] of Object.entries(backgrounds.roles)) {
    const original = `url("../${asset.path}")`;
    if (backgroundCss.split(original).length !== 2) throw new Error(`Ambiguous audited background: ${role}`);
    backgroundCss = backgroundCss.replace(original, `var(--lux-bg-${role}, none)`);
  }
  write(backgroundCssFile, backgroundCss);
  for (const name of ['public-content.php', 'public-content-manifest.json']) fs.copyFileSync(path.join(sourceDir, 'scripts/templates', name), path.join(themeDir, name));
  const storyInputs = Object.entries(journalInputs).filter(([, article]) => article.type !== 'recipe').map(([id, article]) => ({...article, id, lang:id.startsWith('zh-') ? 'zh' : 'en', body:renderArticleContent(article.opening || []) + (article.sections || []).map(([heading, paragraphs], i) => `<h2>${escapeHtml(heading)}</h2>${renderArticleContent(paragraphs)}${(article.sectionMedia?.[i] || []).map(media => `<figure><img src="${escapeHtml(media.src)}" alt="${escapeHtml(media.alt || heading)}"></figure>`).join('')}`).join('') + (article.quote ? `<blockquote>${escapeHtml(article.quote)}</blockquote>` : '')}));
  for (const story of storyInputs) {
    const key = story.id.replace(/^(?:zh|en)-/, '');
    const group = ['harvest','truffle','service'].includes(key) ? 0 : ['malossol','champagne'].includes(key) ? 1 : key === 'mother-of-pearl' ? 2 : -1;
    if (group >= 0) story.archiveGroup = (story.lang === 'zh' ? ['品牌与产业','品鉴与文化','品质与溯源'] : ['Brand & Industry','Tasting & Culture','Quality & Traceability'])[group];
  }
  for (const story of storyInputs.filter(item => /^(?:zh|en)-about$/.test(item.id))) {
    const zh = story.lang === 'zh';
    story.aboutPresentation = {
      divider: {src:'__LUX_MEDIA__media/brand/about-aquaculture-divider.webp', alt:zh ? '山水之间的可持续水产养殖场' : 'Sustainable aquaculture among mountains and clear water', section:2},
      tour: {url:'https://trufflebar.com/vr/', title:zh ? '曼谷 TruffleBar & Restaurant 360° 全景体验' : 'TruffleBar & Restaurant Bangkok 360° virtual tour', caption:zh ? 'TruffleBar & Restaurant · 曼谷全景体验' : 'TruffleBar & Restaurant · Bangkok Virtual Tour', linkLabel:zh ? '全屏打开' : 'Open Full Screen', section:1},
      labels: {kicker:'Group Story', title:zh ? '关于我们' : 'About Us', journal:zh ? '品牌调查' : 'LuxurEat (露意膳) Journal', story:zh ? '品牌故事' : 'Brand Story', madeIn:zh ? '意大利制造' : 'Made in Italy', portrait:zh ? 'Roberto Ugolini 肖像' : 'Portrait of Roberto Ugolini'},
    };
  }
  write(path.join(themeDir, 'content-seed-manifest.json'), JSON.stringify(contentSeed(sourceDir, productInputs, loadData('assets/data/gallery.js', 'LUXUREAT_GALLERY_DATA'), eventInputs, storyInputs)));
  for (const name of ['editorial-maintenance.php', 'editorial-data.php']) fs.copyFileSync(path.join(sourceDir, 'scripts/templates', name), path.join(themeDir, name));
  const mediaPath = url => String(url || '').split('/assets/')[1]?.split('?')[0] || '';
  const catalogRecords = productInputs.filter(product => ['caviar', 'packaging'].includes(product.category)).map(product => {
    const media = new Set([product.image, ...(product.gallery || []), product.brochure, product.cataloguePdf, product.specificationPdf]);
    for (const item of [...(product.showcaseMedia || []), ...(product.storyMedia || []), ...(product.storageImages || [])]) {
      media.add(typeof item === 'string' ? item : item.src);
      if (item.poster) media.add(item.poster);
    }
    const names = [...media].map(mediaPath).filter(Boolean);
    const prose = `<p>${escapeHtml(product.desc)}</p>${(product.descriptionSections || []).map(section => `<h2>${escapeHtml(section.title)}</h2><ul>${section.items.map(text => `<li>${escapeHtml(text)}</li>`).join('')}</ul>`).join('')}`;
    const details = `<dl>${(product.details || []).map(detail => `<dt>${escapeHtml(detail.label)}</dt><dd>${escapeHtml(detail.value)}</dd>`).join('')}</dl>`;
    const links = (product.relatedLinks || []).map(link => `<p><a class="lux-recipe-product-link" href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a></p>`).join('');
    return { id: product.lang + '-' + product.id, kind: 'product', lang: product.lang, title: product.title, intro: product.desc, category: product.eyebrow, route: productRoute(product), data: product, media: names, cover: mediaPath(product.image), body: prose + details + links + names.map(name => /\.mp4$/.test(name) ? `<video controls src="__LUX_MEDIA__${name}"></video>` : /\.pdf$/.test(name) ? `<p><a href="__LUX_MEDIA__${name}">${escapeHtml(name.split('/').pop())}</a></p>` : `<figure><img src="__LUX_MEDIA__${name}" alt="${escapeHtml(product.title)}"></figure>`).join('') };
  });
  for (const article of articleInputs.filter(article => article.topic === 'tartare' || ['caviar-nutrition', 'caviar-omega-3', 'truffle-italian-truffle-map'].includes(article.slug))) {
    const images = [...article.cmsHtml.matchAll(/src="([^"]+)"/g)].map(match => mediaPath(match[1])).filter(Boolean);
    const body = article.cmsHtml.replace(/src="([^"]+)"/g, (tag, url) => mediaPath(url) ? `src="__LUX_MEDIA__${mediaPath(url)}"` : tag);
    catalogRecords.push({ id: article.lang + '-academy-' + article.slug, kind: 'blog', refresh: true, lang: article.lang, title: article.title, seoTitle: seoTitle(article.title, articleRoute(article)), intro: article.intro, category: article.topicLabel, topic: article.topic, route: articleRoute(article), media: [mediaPath(article.image), ...images], cover: mediaPath(article.image), body });
  }
  for (const item of newsManifest.filter(item => ['tincaviar-original-tins', 'fuyuan-sturgeon-caviar-origin', 'truffelixir-sweet-world'].includes(item.id))) {
    const names = [item.cover, ...[...item.body.matchAll(/__LUX_MEDIA__([a-zA-Z0-9/._-]+)/g)].map(match => match[1])].filter(Boolean);
    catalogRecords.push({ ...item, kind: 'news', refresh: true, route: `${item.lang === 'en' ? 'en/' : ''}news/${item.id}`, media: [...new Set(names)] });
  }
  write(path.join(themeDir, 'catalog-manifest.json'), JSON.stringify(catalogRecords));

  const migrationPages = Object.fromEntries(pages.map((page) => [page.route, { title: `${page.lang === 'zh' ? '中文' : 'English'} · ${page.seo.title.split(' | ')[0]}`, file: `pages/${page.lang}/${page.slug}.php` }]));
  for (const record of JSON.parse(fs.readFileSync(path.join(sourceDir, 'scripts/templates/collection-pages-manifest.json'), 'utf8')).records) migrationPages[record.route] = {title: `${record.lang === 'zh' ? '中文' : 'English'} · ${record.title}`, file: `pages/${record.lang}/blog/tartare.php`};
  write(path.join(themeDir, 'migration-pages.json'), JSON.stringify(migrationPages, null, 2));
  write(path.join(themeDir, 'index.php'), indexPhp());
  write(path.join(themeDir, 'page.php'), pagePhp());
  write(path.join(themeDir, 'single.php'), pagePhp());
  write(path.join(themeDir, 'routes.php'), buildRoutesPhp());
  write(path.join(themeDir, 'README.md'), readme());

  for (const [lang, slug, htmlFile] of pageInputs) {
    const outFile = slug === 'index'
      ? path.join(themeDir, 'pages', lang, 'index.php')
      : path.join(themeDir, 'pages', lang, `${slug}.php`);
    write(outFile, convertHtml(htmlFile, lang));
  }
  for (const lang of ['zh', 'en']) {
    const title = lang === 'zh' ? '塔塔料理：海鲜、鱼肉与肉类塔塔' : 'Tartare: Seafood, Fish and Meat';
    const description = lang === 'zh' ? '探索 LuxurEat 与 Ugolini Group 的塔塔系列、食材选择、风味搭配与专业餐桌呈现。' : 'Explore LuxurEat and Ugolini Group tartare, ingredient selection, flavour pairings and professional presentation.';
    const body = `<main class="lux-article-page">${breadcrumbHtml(lang, 'blog.html', lang === 'zh' ? '知识博客' : 'Knowledge Blog', title)}<h1>${title}</h1><p>${description}</p><div class="lux-academy-list">${articleInputs.filter(article => article.lang === lang && article.topic === 'tartare').map(article => `<article class="lux-academy-card"><a class="lux-academy-card-media" href="/${articleRoute(article)}/" data-reader-open="${lang}-academy-${article.slug}"><img src="${articleAsset(article.image)}" alt="${escapeHtml(article.title)}" loading="lazy"></a><div class="lux-academy-card-copy"><h2><a href="/${articleRoute(article)}/" data-reader-open="${lang}-academy-${article.slug}">${escapeHtml(article.title)}</a></h2><p>${escapeHtml(article.intro)}</p></div></article>`).join('')}</div></main>`;
    write(path.join(themeDir, 'pages', lang, 'blog/tartare.php'), detailPageHtml({ lang, pageKey: 'blog', title, description, route: `${lang === 'en' ? 'en/' : ''}blog/tartare`, alternateRoute: `${lang === 'zh' ? 'en/' : ''}blog/tartare`, body }));
  }
  for (const article of articleInputs) {
    write(path.join(themeDir, 'pages', article.lang, 'blog', `${article.slug}.php`), articlePageHtml(article));
  }
  for (const product of productInputs) {
    write(path.join(themeDir, 'pages', product.lang, 'product', `${product.id}.php`), productPageHtml(product));
  }
  for (const recipe of recipeInputs) {
    write(path.join(themeDir, 'pages', recipe.lang, 'recipe', `${recipe.slug}.php`), recipePageHtml(recipe));
  }
  for (const item of brandNewsInputs) {
    write(path.join(themeDir, 'pages', item.lang, 'news', `${item.id}.php`), brandNewsPageHtml(item));
  }

  execFileSync('zip', ['-qr', zipFile, 'luxureat-static', '-x', '*.DS_Store', '__MACOSX/*'], {
    cwd: outputRoot,
    stdio: 'inherit',
  });

  console.log(`Theme written to ${themeDir}`);
  console.log(`Theme zip written to ${zipFile}`);
}

await build();
