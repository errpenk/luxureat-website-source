import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const root = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
const themeDir = path.join(root, 'luxureat-static');
const zipFile = path.join(root, 'luxureat-static-theme.zip');

const expectedRoutes = [
  'zh',
  'zh/new',
  'zh/product',
  'zh/recipe',
  'zh/about-us',
  'zh/brand',
  'zh/cooperation',
  'zh/certification',
  'zh/china-market-insights',
  'zh/import-export-services',
  'zh/contact',
  'en',
  'en/new',
  'en/product',
  'en/recipe',
  'en/about-us',
  'en/brand',
  'en/cooperation',
  'en/certification',
  'en/china-market-insights',
  'en/import-export-services',
  'en/contact',
];

const failures = [];

function assert(condition, message) {
  if (!condition) failures.push(message);
}

function read(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

function hasExactHref(source, href) {
  const values = [];
  let offset = 0;
  while (offset < source.length) {
    const index = source.indexOf('href=', offset);
    if (index === -1) break;
    const quote = source[index + 5];
    if (quote !== '"' && quote !== "'") {
      offset = index + 5;
      continue;
    }
    const start = index + 6;
    const end = source.indexOf(quote, start);
    if (end === -1) break;
    values.push(source.slice(start, end));
    offset = end + 1;
  }
  return values.includes(href);
}

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

assert(fs.existsSync(themeDir), 'theme folder luxureat-static exists');
for (const file of [
  'style.css',
  '.htaccess',
  'index.php',
  'page.php',
  'functions.php',
  'routes.php',
  'integration.css',
  'assets/js/core.js',
  'assets/js/search.js',
  'assets/data/search-index-zh.json',
  'assets/data/search-index-en.json',
  'assets/js/products.js',
  'assets/js/events.js',
  'assets/js/journal.js',
  'assets/js/brand.js',
  'assets/media/brand/luxureat-logo.png',
  'assets/media/brand/wechat-qr.webp',
  'assets/media/journal/about-caviar.webp',
  'assets/media/brand/home-values-caviar-plating.webp',
  'assets/data/products.js',
  'assets/data/events.js',
  'assets/data/journal.js',
  'assets/data/brand.js',
  'assets/documents/tin-caviar-brochure.pdf',
  'assets/documents/luxureat-brochure.pdf',
  'screenshot.png',
  'README.md',
  'robots.txt',
  'llms.txt',
  'sitemap.xml',
  'google053137c136af2773.html',
]) {
  assert(fs.existsSync(path.join(themeDir, file)), `${file} exists`);
}

const styleCss = read(path.join(themeDir, 'style.css'));
assert(/Theme Name:\s*LuxurEat Static/i.test(styleCss), 'style.css declares the LuxurEat Static theme name');
const functionsPhp = read(path.join(themeDir, 'functions.php'));
const assetsByPath = functionsPhp.match(/\$assets_by_path = array\(([\s\S]*?)\n    \);/)?.[1] || '';
assert(assetsByPath.length > 0, 'generated route asset mapping exists');
for (const [, route, handles] of assetsByPath.matchAll(/'([^']+)' => array\(([^)]*)\)/g)) {
  if (handles.includes("'core'")) assert(handles.includes("'image-variants'") && handles.indexOf("'image-variants'") < handles.indexOf("'core'"), `${route} registers core's image dependency so WordPress prints the video runtime`);
}
const generatedPages = walk(path.join(themeDir, 'pages')).filter((file) => file.endsWith('.php')).map(read).join('\n');
for (const file of walk(path.join(themeDir, 'pages/en')).filter((file) => file.endsWith('.php'))) {
  const html = read(file).replace(/<\?php[\s\S]*?\?>/g, '');
  const titleMarkup = read(file).match(/<title>(.*?)<\/title>/)?.[1];
  const title = titleMarkup?.match(/seo_value\('title', '(.*)'\)/)?.[1]?.replace(/\\(['\\])/g, '$1') || titleMarkup;
  assert(title && title.length <= 70, `${file} has a concise search title`);
  for (const image of html.matchAll(/<img\b[^>]*>/gi)) assert(/\balt\s*=/.test(image[0]), `${file} image has an alt attribute`);
}
for (const [page, count] of [['blog', 72], ['product', 60], ['recipe', 25], ['brand', 17]]) {
  for (const lang of ['zh', 'en']) {
    const html = read(path.join(themeDir, `pages/${lang}/${page}.php`));
    const links = html.match(/<nav class="lux-static-detail-links"[^>]*><ul>([\s\S]*?)<\/ul><\/nav>/)?.[1];
    assert(links, `${lang}/${page} needs server-rendered detail links`);
    assert((links.match(/<li>(?:<h3>)?<a href=/g) || []).length === count, `${lang}/${page} detail links are incomplete`);
    if (lang === 'en' && ['blog', 'product'].includes(page)) assert((links.match(/<h3>/g) || []).length === count, `${lang}/${page} fallback entries need descriptive headings`);
  }
}
assert(!/srcset="[^"\n]*get_template_directory_uri\(\) \. '\/assets\/[^']+ \d+w/.test(generatedPages), 'generated srcset descriptors remain outside PHP asset paths');
assert(!generatedPages.includes('data-account-open') && !generatedPages.includes('lux-account-link') && !generatedPages.includes('lux-bag-link') && !generatedPages.includes('data-bag-count'), 'generated bilingual pages contain no consumer account or shopping-bag header entry point');
assert(fs.statSync(path.join(themeDir, 'screenshot.png')).size <= 100 * 1024, 'theme preview screenshot stays below 100 KB');
assert(!walk(themeDir).some((file) => path.basename(file) === '.DS_Store'), 'theme package excludes Finder metadata');
assert(functionsPhp.includes('wp_enqueue_style'), 'functions.php enqueues styles');
assert(!functionsPhp.includes("media='print' onload"), 'WordPress applies the final shared stylesheet before first paint');
assert(functionsPhp.includes("'products' => array('src' => 'assets/js/products.js', 'dependencies' => array('product-data', 'reader-share'))"), 'functions.php loads product data before product behavior');
assert(functionsPhp.includes("'events' => array('src' => 'assets/js/events.js'") && functionsPhp.includes("'journal' => array('src' => 'assets/js/journal.js'"), 'functions.php registers event and journal domain scripts');
assert(functionsPhp.includes("'zh/product' => array('image-variants', 'core', 'content-links', 'search', 'chat', 'product-data', 'reader-share', 'products', 'buy-soon')"), 'functions.php loads shared and product behavior in dependency order');
assert(functionsPhp.includes("'blog/nutrition-labels' => array('image-variants', 'core', 'content-links', 'search')"), 'detail pages load global search');
assert(functionsPhp.includes("'core' => array('src' => 'assets/js/core.js', 'dependencies' => array('image-variants'))"), 'core runtime does not depend on responsive image mappings');
assert(functionsPhp.includes("'chat' => array('src' => 'assets/js/chat.js', 'dependencies' => array('core'))"), 'lightweight chat UI loads after the critical runtime');
assert(functionsPhp.includes('wp_enqueue_script'), 'functions.php enqueues scripts');
assert(functionsPhp.includes('luxureat_static_defer_scripts') && functionsPhp.includes("add_filter('script_loader_tag'"), 'functions.php defers theme scripts without changing dependency order');
assert(functionsPhp.includes('luxureat_static_cache_headers') && functionsPhp.includes('stale-while-revalidate=86400'), 'functions.php enables short anonymous page caching');
assert(functionsPhp.includes('s-maxage=300, stale-while-revalidate=300') && functionsPhp.includes("add_action('send_headers', 'luxureat_static_hide_server_version', PHP_INT_MAX)"), 'functions.php bounds anonymous HTML cache age below newsletter proof expiration');
assert(functionsPhp.includes('add_rewrite_rule'), 'functions.php registers rewrite rules');
assert(functionsPhp.includes('flush_rewrite_rules'), 'functions.php flushes rewrite rules on theme switch');
assert(functionsPhp.includes('luxureat_static_refresh_changed_routes') && functionsPhp.includes('luxureat_static_route_version'), 'theme updates refresh changed WordPress routes once');
assert(functionsPhp.includes("function_exists('wp_cache_clear_cache')") && functionsPhp.includes('wp_cache_clear_cache();'), 'theme deployments clear stale WP Super Cache pages once');
assert(functionsPhp.includes('luxureat_static_reject_noncanonical_requests') && functionsPhp.includes('status_header(410)') && functionsPhp.includes("header('X-Robots-Tag: noindex, nofollow'"), 'spam and noncanonical public URLs return an explicit non-indexable 410');
assert(functionsPhp.includes("define('DONOTCACHEPAGE', true);") && functionsPhp.indexOf("define('DONOTCACHEPAGE', true);") < functionsPhp.indexOf('status_header(410);'), '410 responses bypass WP Super Cache');
assert(functionsPhp.includes("'product-category/uncategorized'"), 'obsolete WooCommerce uncategorized archive returns 410');
assert(functionsPhp.includes('luxureat_static_disable_consumer_commerce') && functionsPhp.includes("in_array($path, array('cart', 'checkout', 'my-account', 'en/cart', 'en/checkout', 'en/my-account'), true)") && functionsPhp.includes("luxureat_static_url($language . '/product'), 301"), 'legacy WooCommerce consumer pages redirect to the product catalogue even without WooCommerce conditional tags');
assert(functionsPhp.includes('luxureat_static_publish_root_metadata') && functionsPhp.includes("add_action('after_setup_theme', 'luxureat_static_publish_root_metadata', 1)") && functionsPhp.includes("array('robots.txt', 'llms.txt', 'sitemap.xml', '.well-known/ard.json')") && functionsPhp.includes("trailingslashit(ABSPATH) . $filename") && functionsPhp.includes('luxureat_static_search_metadata_endpoint') && functionsPhp.includes("add_action('init', 'luxureat_static_search_metadata_endpoint', -100)") && functionsPhp.includes("'/robots.txt' =>") && functionsPhp.includes("'/llms.txt' =>") && functionsPhp.includes("'/sitemap.xml' =>") && functionsPhp.includes("'/.well-known/ard.json' =>") && functionsPhp.includes("header_remove('X-Robots-Tag')") && functionsPhp.includes("header_remove('Set-Cookie')") && functionsPhp.includes("header('Vary: Accept-Encoding', true)") && functionsPhp.includes('luxureat_baidu_site_verification'), 'root search metadata publishing and cacheable fallbacks ship in the generated theme');
assert(functionsPhp.includes("'/catalogues/tin-caviar-brochure.pdf' =>") && functionsPhp.includes("'/catalogues/luxureat-brochure.pdf' =>") && functionsPhp.includes("'application/pdf'"), 'stable public catalogue PDF endpoints ship in the generated theme');
assert(!/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(functionsPhp), 'functions.php contains no invalid control characters');
assert(functionsPhp.includes("preg_replace('#/+#', '/', $path)"), 'functions.php normalizes repeated slashes with a valid PHP regex');
assert(functionsPhp.includes('function luxureat_static_url('), 'functions.php provides host-compatible route URLs');
assert(functionsPhp.includes("'type' => 'WebPage', 'contentType' => 'Product'") && functionsPhp.includes("'type' => 'Recipe'") && functionsPhp.includes("'type' => 'NewsArticle'") && functionsPhp.includes("'@type' => 'BreadcrumbList'"), 'theme exposes catalog, Recipe, NewsArticle and breadcrumb structured data');
assert(!fs.existsSync(path.join(themeDir, 'pages/zh/events')) && !fs.existsSync(path.join(themeDir, 'pages/en/events')), 'removed standalone event layouts are not generated');
assert(functionsPhp.includes("wp_safe_redirect(luxureat_static_url($brand_route, '#event-' . rawurlencode($matches[2])), 301)"), 'legacy standalone event URLs redirect to the Brand News reader');
const zhRecipePages = fs.readdirSync(path.join(themeDir, 'pages/zh/recipe')).filter((file) => file.endsWith('.php'));
const enRecipePages = fs.readdirSync(path.join(themeDir, 'pages/en/recipe')).filter((file) => file.endsWith('.php'));
assert(zhRecipePages.length === 25 && enRecipePages.length === 25, 'theme contains all 25 bilingual recipe detail pairs');
const zhNewsPages = fs.readdirSync(path.join(themeDir, 'pages/zh/news')).filter((file) => file.endsWith('.php'));
const enNewsPages = fs.readdirSync(path.join(themeDir, 'pages/en/news')).filter((file) => file.endsWith('.php'));
assert(zhNewsPages.length === 17 && enNewsPages.length === 17, 'theme contains all seventeen bilingual Brand News detail pairs');
const recipeDetail = read(path.join(themeDir, 'pages/zh/recipe/truffle-eggs.php'));
assert(recipeDetail.includes("luxureat_cms_detail('zh-recipe-truffle-eggs', 'zh', 'recipe')") && functionsPhp.includes('class="lux-breadcrumb"') && functionsPhp.includes('<h1 id="lux-reader-title">'), 'recipe details expose a visible breadcrumb and one primary heading');
assert(functionsPhp.includes("get_option('home')"), 'route URLs use the unfiltered WordPress home option');
assert(!functionsPhp.includes('home_url($pretty_paths[$path])'), 'route URLs are not rewritten by language-plugin home_url filters');
assert(functionsPhp.includes('function luxureat_static_pretty_paths('), 'functions.php defines canonical pretty route URLs');
assert(functionsPhp.includes("'zh/product' => '/product/'"), 'functions.php maps the Chinese product route to /product/');
assert(functionsPhp.includes("'zh/new' => '/new/'"), 'functions.php maps the Chinese new-arrivals route to /new/');
assert(functionsPhp.includes("'zh/brand' => '/brand/'"), 'functions.php maps the Chinese brand route to /brand/');
assert(functionsPhp.includes("'en/product' => '/en/product/'"), 'functions.php maps the English products route to /en/product/');
assert(functionsPhp.includes("'en/new' => '/en/new/'"), 'functions.php maps the English new-arrivals route to /en/new/');
assert(functionsPhp.includes("'en/brand' => '/en/brand/'"), 'functions.php maps the English news route');
assert(functionsPhp.includes("'zh/brand.html' => 'zh/brand'") && functionsPhp.includes("'en/brand.html' => 'en/brand'"), 'legacy bilingual HTML routes redirect to canonical URLs');
assert(functionsPhp.includes("'en/certification' => '/en/certification/'"), 'functions.php maps the English certification route');
assert(functionsPhp.includes("'en/caviar' => 'en/product'"), 'legacy English caviar route redirects to product');
assert(functionsPhp.includes("'en/private' => 'en/cooperation'"), 'legacy English private route redirects to cooperation');
assert(functionsPhp.includes('function luxureat_static_seo_head()') && functionsPhp.includes("rel=\"canonical\"") && functionsPhp.includes("hreflang=\"zh-CN\"") && functionsPhp.includes('application/ld+json'), 'functions.php emits canonical, alternate-language, social and structured SEO metadata');
assert(functionsPhp.includes('luxureat_static_disable_yoast_output') && functionsPhp.includes("remove_action('wpseo_head'") && functionsPhp.includes('Front_End_Integration::class'), 'static routes use the theme SEO output without duplicate Yoast metadata');
assert(!functionsPhp.includes("add_query_arg('luxureat_path'"), 'functions.php does not generate query-based route URLs');
assert(!functionsPhp.includes('wp_ajax_nopriv_luxureat_account') && !functionsPhp.includes('wc_create_new_customer') && !functionsPhp.includes('wp_signon('), 'functions.php does not expose consumer account registration or login endpoints');
assert(functionsPhp.includes("wp_ajax_nopriv_luxureat_contact") && functionsPhp.includes("wp_mail('roberto@ugolinigroup.com'"), 'contact enquiries are emailed to the requested recipient');
assert(functionsPhp.includes("'LuxureatContact'") && functionsPhp.includes("wp_create_nonce('luxureat_contact')"), 'contact pages receive a nonce-protected AJAX endpoint');
assert(functionsPhp.includes("$subject = $name . ' + ' . $inquiry_labels[$inquiry_type]"), 'contact email subjects contain only the name and Italian enquiry type');
assert(functionsPhp.includes('luxureat_static_mailpoet_subscribe') && functionsPhp.includes("'send_confirmation_email' => true") && functionsPhp.includes('wp_ajax_nopriv_luxureat_newsletter'), 'functions.php preserves the standalone MailPoet double opt-in newsletter');
assert(!functionsPhp.includes('woocommerce_store_api_cart_item_images') && !functionsPhp.includes('luxureat_static_woo_catalog') && !functionsPhp.includes('LuxureatWooCatalog'), 'legacy WooCommerce catalogue and checkout image bridges are removed');
assert(functionsPhp.includes("'zh' => array('image-variants', 'core', 'content-links', 'search', 'chat', 'home-interactions', 'buy-soon')") && functionsPhp.includes("'en' => array('image-variants', 'core', 'content-links', 'search', 'chat', 'home-interactions', 'buy-soon')"), 'WordPress homepages enqueue home interactions alongside responsive mappings and chat');
assert(functionsPhp.includes('function luxureat_static_trim_plugin_assets()') && functionsPhp.includes("'jetpack-stats'") && !functionsPhp.includes("'google_gtagjs', 'jquery'"), 'static routes remove duplicate commerce analytics without removing Google Analytics');
assert(functionsPhp.includes("add_action('wp_print_styles', 'luxureat_static_trim_plugin_assets', PHP_INT_MAX)") && functionsPhp.includes("remove_action('wp_head', 'print_emoji_detection_script', 7)"), 'late WooCommerce styles and emoji detection remain on static routes');
assert(functionsPhp.includes("add_filter('wp_resource_hints', 'luxureat_static_resource_hints', PHP_INT_MAX, 2)") && functionsPhp.includes("[ic]0\\.wp\\.com"), 'unused WordPress CDN preconnects are not filtered after plugins add their hints');
assert(functionsPhp.includes("add_filter('style_loader_tag', 'luxureat_static_filter_plugin_style', PHP_INT_MAX, 2)") && functionsPhp.includes("data-lux-analytics-src"), 'late commerce styles or analytics still compete with the mobile critical path');
assert(!functionsPhp.includes('luxureat_checkout') && !functionsPhp.includes('LuxureatCheckout') && !functionsPhp.includes('wc_get_checkout_url'), 'legacy checkout handoff and frontend localization are removed');
assert(!functionsPhp.includes('woocommerce_package_rates') && !functionsPhp.includes('woocommerce_available_payment_gateways') && !functionsPhp.includes('woocommerce_blocks_checkout_block_registration'), 'consumer checkout, shipping and payment customizations are removed');
assert(!functionsPhp.includes('retrieve_password(') && !functionsPhp.includes('luxureat_static_send_verification') && !functionsPhp.includes('_luxureat_email_verified'), 'consumer password reset and email-verification flows are removed');
assert(!functionsPhp.includes("add_filter('authenticate'") && !functionsPhp.includes("add_filter('login_errors'") && !functionsPhp.includes("add_filter('password_hint'") && !functionsPhp.includes("add_action('validate_password_reset'"), 'consumer authentication filters no longer alter WordPress administrator authentication');
assert(functionsPhp.includes('luxureat_static_verify_bot_challenge') && functionsPhp.includes("'LuxureatNewsletter'") && functionsPhp.includes("wp_create_nonce('luxureat_newsletter')"), 'newsletter requests retain their nonce and proof-of-work bot challenge');
assert(!functionsPhp.includes('luxureat_bag') && !functionsPhp.includes('woocommerce_payment_complete') && !functionsPhp.includes('_luxureat_bag_reduced'), 'saved bags and paid-order reconciliation are removed');
assert(!functionsPhp.includes("wp_send_new_user_notification_to_admin") && !functionsPhp.includes('luxureat_static_silence_account_admin_mail'), 'WordPress administrator notification emails are no longer suppressed');
assert(functionsPhp.includes("$_GET['for'] !== 'jetpack'") && functionsPhp.includes('luxureat_static_remove_xmlrpc_pingbacks') && functionsPhp.includes("'pingback.ping'"), 'XML-RPC permits Jetpack requests only and keeps legacy pingback methods disabled');
assert(functionsPhp.includes("remove_action('wp_head', 'rsd_link')"), 'pages do not advertise the restricted legacy RSD endpoint');
assert(functionsPhp.includes("cookie .= '; SameSite=Lax'") && functionsPhp.includes('header_register_callback'), 'authentication cookie headers receive SameSite=Lax immediately before sending');
assert(functionsPhp.includes("'Content-Security-Policy'") && functionsPhp.includes("'X-Content-Type-Options'") && functionsPhp.includes("'Permissions-Policy'"), 'front-end responses include hardened security headers');

const indexPhp = read(path.join(themeDir, 'index.php'));
assert(indexPhp.includes('wp_safe_redirect'), 'index.php redirects root and alias routes');
assert(indexPhp.includes('status_header(404)'), 'index.php has a 404 branch');
assert(indexPhp.includes('routes.php'), 'index.php loads the static route map');
assert(!indexPhp.includes("wp_safe_redirect(home_url('/zh/')"), 'index.php does not redirect root to /zh/ when server rewrites are unavailable');
assert(indexPhp.includes("$path = 'zh';"), 'index.php serves Chinese home at the site root');
assert(indexPhp.includes('$path = $target_path;'), 'index.php can render alias routes that are already canonical pretty URLs');
assert(indexPhp.includes('$request_path === $path') && indexPhp.includes('$canonical_request_path !== $request_path'), 'index.php redirects duplicate route addresses to their canonical pretty URLs');

const pagePhp = read(path.join(themeDir, 'page.php'));
assert(pagePhp.includes('the_content()') && pagePhp.includes("body_class('lux-wp-page-shell')"), 'page.php preserves the generic branded WordPress page shell');
assert(!functionsPhp.includes('woocommerce_account_menu_items') && !functionsPhp.includes('luxureat_static_account_language') && !functionsPhp.includes('woocommerce_get_endpoint_url'), 'custom WooCommerce customer-account navigation and language handling are removed');
assert(pagePhp.includes('luxureat-logo.png') && !pagePhp.includes('is_checkout') && !pagePhp.includes('wc_get_checkout_url'), 'page.php preserves branding without consumer checkout behavior');
assert(!pagePhp.includes('is_account_page') && !pagePhp.includes('My account') && !pagePhp.includes('我的账户'), 'page.php contains no consumer account presentation');

const routesPhp = read(path.join(themeDir, 'routes.php'));
for (const route of expectedRoutes) {
  const routePattern = new RegExp(`['"]${route.replace('/', '\\/')}['"]\\s*=>`);
  assert(routePattern.test(routesPhp), `routes.php maps ${route}`);
  const filePath = route === 'zh' || route === 'en'
    ? path.join(themeDir, 'pages', route, 'index.php')
    : path.join(themeDir, 'pages', `${route}.php`);
  assert(fs.existsSync(filePath), `page file exists for ${route}`);
}

const pageFiles = walk(path.join(themeDir, 'pages')).filter((file) => file.endsWith('.php'));
assert(pageFiles.length >= expectedRoutes.length, 'converted PHP page files exist');
const renderedPages = pageFiles.map(read).join('\n');
for (const file of ['pages/zh/blog.php', 'pages/en/blog.php']) {
  const source = read(path.join(themeDir, file));
  assert(!source.includes('assets/data/academy.js') && !source.includes('assets/data/academy-columns.js') && !source.includes('assets/js/academy.js'), `${file} relies on the single WordPress academy script enqueue`);
}
for (const file of ['pages/zh/new.php', 'pages/en/new.php']) {
  assert(!read(path.join(themeDir, file)).includes('assets/js/new-arrivals.js'), `${file} relies on the single WordPress new-arrivals script enqueue`);
}
for (const file of ['pages/zh/certification.php', 'pages/en/certification.php']) {
  assert(!read(path.join(themeDir, file)).includes('assets/js/certification-ui.js'), `${file} relies on the single WordPress certification script enqueue`);
}
assert(!/<(?:span|i)\b[^>]*\bmaterial-symbols-outlined\b[^>]*>\s*[a-z0-9_]+\s*<\/(?:span|i)>/i.test(renderedPages), 'rendered pages do not expose translatable icon ligature text');
assert([...renderedPages.matchAll(/<(?:span|i)\b[^>]*\bmaterial-symbols-outlined\b[^>]*>\s*<\/(?:span|i)>/gi)].every((match) => /\bdata-icon=["'][a-z0-9_]+["']/.test(match[0]) && /\btranslate=["']no["']/.test(match[0])), 'rendered material icons use translation-safe empty markup');
for (const file of pageFiles) {
  const rel = path.relative(themeDir, file);
  const source = read(file);
  assert(source.includes('wp_head();'), `${rel} calls wp_head()`);
  assert(source.includes('wp_footer();'), `${rel} calls wp_footer()`);
  assert(!source.includes('../integration.css'), `${rel} does not link ../integration.css directly`);
  assert(!source.includes('../main.js'), `${rel} does not load obsolete root main.js`);
  assert(!source.includes('../latest-event.js'), `${rel} does not load obsolete root latest-event.js`);
  assert(!source.includes('../assets/'), `${rel} does not use relative asset paths`);
  assert(!/href=["'](?!https?:\/\/)[^"']*\.html(?:[#?][^"']*)?["']/.test(source), `${rel} has no .html internal hrefs`);
  assert(!source.includes("home_url('/zh/") && !source.includes("home_url('/en/"), `${rel} does not require pretty permalink routes`);
  assert(source.includes('luxureat_static_url('), `${rel} uses host-compatible route URLs`);
}
assert(/data-lux-autoplay[^>]*class="lux-hero-video"[^>]*\bpreload="none"/.test(renderedPages), 'first-screen hero videos defer transfer until the page load event');
assert(!/class="[^"]*(?:lux-about-program-media|lux-cert-capability-video|lux-meet-map-video)[^"]*"[^>]*\sautoplay(?:\s|=|>)/.test(renderedPages), 'offscreen background videos do not compete with the first screen');
assert(/class="[^"]*(?:lux-about-program-media|lux-cert-capability-video)[^"]*"[^>]*\bdata-lux-autoplay\b[^>]*\bpreload="none"/.test(renderedPages), 'offscreen background videos load only near the viewport');

const zhCaviar = read(path.join(themeDir, 'pages/zh/product.php'));
const zhGifting = read(path.join(themeDir, 'pages/zh/cooperation.php'));
assert(zhCaviar.includes('data-lux-caviar-controls'), 'Chinese caviar page marks the filter toolbar for caviar controls');
assert(!zhGifting.includes('企业专线'), 'gift inquiry phone does not show the enterprise hotline label');
assert(!zhCaviar.includes('top-[89px]'), 'Chinese caviar filter toolbar does not leave an 89px sticky gap under the header');
assert(zhCaviar.includes('top-[78px]'), 'Chinese caviar filter toolbar sticks directly below the desktop header');
assert(zhCaviar.includes('data-caviar-filter="all"'), 'Chinese caviar page has an all filter button');
assert(zhCaviar.includes('data-caviar-filter="caviar"') && zhCaviar.includes('data-caviar-filter="truffle"') && zhCaviar.includes('data-caviar-filter="pizza"') && zhCaviar.includes('data-caviar-filter="olive-oil"') && zhCaviar.includes('data-caviar-filter="gelato"'), 'Chinese product page restores the original product-category filters');
assert(zhCaviar.includes('data-caviar-view="grid"'), 'Chinese caviar page has a grid view button');
assert(zhCaviar.includes('data-caviar-view="list"'), 'Chinese caviar page has a list view button');
assert(zhCaviar.includes('data-caviar-sort'), 'Chinese caviar page has a sort control');
assert(zhCaviar.includes('data-caviar-sort-menu'), 'Chinese caviar page has a collapsible sort menu');
assert(zhCaviar.includes('data-caviar-sort-option="recommended"'), 'Chinese caviar sort menu has a recommended option');
assert(zhCaviar.includes('data-caviar-sort-option="price-asc"') && zhCaviar.includes('价格低到高'), 'Chinese product sort menu has a price ascending option');
assert(zhCaviar.includes('data-caviar-sort-option="price-desc"') && zhCaviar.includes('价格高到低'), 'Chinese product sort menu has a price descending option');
assert(zhCaviar.includes('data-caviar-grid'), 'Chinese caviar page marks the product grid');

const coreJs = read(path.join(themeDir, 'assets/js/core.js'));
const chatJs = read(path.join(themeDir, 'assets/js/chat.js'));
assert(chatJs.includes('document.createElement("aside")') && !chatJs.includes('greeting.setAttribute("role", "dialog")') && !chatJs.includes('greeting.setAttribute("aria-modal"'), 'chat greeting keeps appropriate non-modal aside semantics');
const runtimeJs = [
  coreJs,
  chatJs,
  ...['engagement.js', 'products.js', 'events.js', 'journal.js'].map((file) => read(path.join(themeDir, 'assets/js', file))),
].join('\n');
const brandJs = read(path.join(themeDir, 'assets/js/brand.js'));
const academyJs = read(path.join(themeDir, 'assets/js/academy.js'));
assert(runtimeJs.includes('initLuxCaviarControls'), 'runtime scripts initializes caviar filter, view, and sort controls');
assert(runtimeJs.includes('data-caviar-item data-species') && runtimeJs.includes('data-price="${Number(product.amount) || 0}"'), 'runtime scripts renders sortable product cards from product data');
assert(runtimeJs.includes('data-caviar-filter'), 'runtime scripts listens to caviar filter buttons');
assert(runtimeJs.includes('data-caviar-view'), 'runtime scripts listens to caviar view buttons');
assert(runtimeJs.includes('data-caviar-sort'), 'runtime scripts listens to the caviar sort control');
assert(runtimeJs.includes('data-caviar-sort-option'), 'runtime scripts listens to explicit sort menu options');
assert(runtimeJs.includes('initLuxReader'), 'runtime scripts initializes the shared reading container');
assert(runtimeJs.includes('data-reader-open'), 'runtime scripts listens to reading-detail triggers');
assert(runtimeJs.includes('data-reader-archive') && runtimeJs.includes('lux-reader-archive'), 'runtime scripts renders journal archive lists inside the shared reader');
assert(runtimeJs.includes('data-reader-archive-filter') && runtimeJs.includes('syncReaderTop'), 'runtime scripts filters the journal archive and hides reader glass at the top');
assert(runtimeJs.includes('initLuxProductDetails'), 'runtime scripts initializes shared product-detail views');
assert(runtimeJs.includes('data-product-open'), 'runtime scripts listens to product-detail triggers');
assert(runtimeJs.includes('luxQuoteHref()') && runtimeJs.includes('企业报价') && runtimeJs.includes('Business Quote') && runtimeJs.includes('data-buy-soon'), 'bilingual product purchase and business quote CTAs are missing');
assert(runtimeJs.includes('data-product-gallery'), 'runtime scripts supports product-detail gallery thumbnails');
assert(runtimeJs.includes('data-product-main-image'), 'runtime scripts switches the product-detail main image');
assert(runtimeJs.includes('lux-product-recent'), 'runtime scripts renders product-detail recommendations');
assert(runtimeJs.includes('data-product-open="${luxEscapeProductHtml(key)}"'), 'product-detail recommendations can open other product details');
assert(runtimeJs.includes('event.target.closest(".lux-product-recent-media")') && runtimeJs.includes('media?.closest(".lux-product-recent-card")'), 'product-detail recommendation images open product details across their full media area');
assert(runtimeJs.includes('data-product-back'), 'product-detail recommendations expose an in-modal back button');
assert(!runtimeJs.includes('!triggers.length && !hash.startsWith("#product-")'), 'product detail listener handles dynamically rendered catalogue buttons');
assert(runtimeJs.includes('data-product-recent-scroll') && runtimeJs.includes('scrollBy'), 'product-detail recommendations have horizontal arrow controls');
assert(!runtimeJs.includes('data-product-quantity') && !runtimeJs.includes('data-product-cart-state') && !runtimeJs.includes('data-product-total'), 'product transaction quantity and cart state are removed');
assert(!runtimeJs.includes('data-bag-') && !runtimeJs.includes('LuxureatBag') && !runtimeJs.includes('luxureat_guest_bag'), 'shopping-bag runtime and markup hooks are removed');
assert(!runtimeJs.includes('data-account-form') && !runtimeJs.includes('data-account-consent') && !runtimeJs.includes('data-account-password-toggle') && !runtimeJs.includes('data-account-forgot'), 'runtime scripts contain no consumer account modal, registration, password, or recovery UI');
assert(!runtimeJs.includes('account=verified') && !runtimeJs.includes('account=verification-failed'), 'runtime scripts contain no consumer account verification query handling');
assert(runtimeJs.includes('data-event-carousel-index'), 'latest events provide clickable thumbnails');
assert(runtimeJs.includes('event.thumbnail || event.displayPoster || event.poster'), 'event thumbnails use delivery-sized poster assets');
assert(runtimeJs.includes('"/en/brand/"') && runtimeJs.includes('`${newsIndexHref}#event-${encodeURIComponent(event.id)}`') && runtimeJs.includes('data-event-open="${escapeHtml(event.id)}"') && runtimeJs.includes('href="${newsIndexHref}#exhibition-map"'), 'home event details open the shared reader with a Brand News hash fallback');
assert(runtimeJs.includes('Number.isFinite(product.stockQuantity)') && !runtimeJs.includes('product.stockQuantity === null ? labels.inStock'), 'unknown stock quantities are not rendered');
assert(runtimeJs.includes('LuxureatNewsletter') && runtimeJs.includes('luxureat_newsletter'), 'newsletter uses its dedicated localized WordPress endpoint');
assert(runtimeJs.includes('crypto.subtle.digest') && runtimeJs.includes('bot_challenge') && runtimeJs.includes('bot_nonce') && runtimeJs.includes('bot_proof'), 'newsletter solves and submits the bot challenge');
{
  const token = '1700000000.challenge.signature';
  const nonce = '0123456789abcdef0123456789abcdef';
  let proof = 0;
  while (!createHash('sha256').update(`${token}:${nonce}:${proof}`).digest('hex').startsWith('000')) proof += 1;
  assert(proof <= 1_000_000, 'bot proof contract can be solved within the server limit');
}
assert(runtimeJs.includes('initLuxFooterActions'), 'runtime scripts initializes footer policy and social popups');
assert(runtimeJs.includes('data-footer-modal'), 'runtime scripts listens to footer modal buttons');
assert(runtimeJs.includes('if (isLegal) body.scrollTop = 0') && runtimeJs.includes('body.focus({ preventScroll: true })'), 'legal modals always reopen at the top without focus moving their scroll position');
assert(runtimeJs.includes('mouseenter'), 'runtime scripts opens gift scenario info on hover');
assert(runtimeJs.includes('lux-reader-layout'), 'runtime scripts renders the editorial article reader layout');
assert(academyJs.includes('window.luxLoadAcademyArticle = loadAcademyArticle') && academyJs.includes('const academyHashId = decodeURIComponent(location.hash)'), 'direct knowledge links load their article before opening the reader');
assert(runtimeJs.includes("event.target.closest('a[href*=\"#reader-\"]')") && runtimeJs.includes('window.luxLoadAcademyArticle(id).then(showTarget)'), 'same-page knowledge links open the requested article instead of only changing the hash');
assert(runtimeJs.includes('lux-reader-cover') && runtimeJs.includes('lux-reader-related-media'), 'runtime scripts renders the editorial article images');
assert(runtimeJs.includes('lux-reader-layout') && runtimeJs.includes('lux-reader-quote'), 'runtime scripts renders long-form reader articles');
assert(!runtimeJs.includes('scrollRestoration'), 'runtime scripts override native scroll restoration');
assert(runtimeJs.includes('luxureat_internal_trail') && runtimeJs.includes('trail.slice(-20)') && runtimeJs.includes('window.LuxureatHasInternalBack = hasInternalBack'), 'internal detail navigation keeps a bounded multi-page return trail');
assert(runtimeJs.includes('window.LuxureatBackInternalLink') && runtimeJs.includes('window.LuxureatCloseInternalLink') && !runtimeJs.includes('LuxureatReturnFromInternalLink'), 'Back traverses the internal trail while Close stays on the current section');
assert(runtimeJs.includes('location.hash !== `#reader-${id}`') && runtimeJs.includes('location.hash.startsWith("#product-")'), 'reader and product detail routes remain restorable while Close clears only the current detail hash');
assert(runtimeJs.includes('lux-back-to-top'), 'runtime scripts adds the back-to-top floating action button');
assert(runtimeJs.includes('lux-back-to-top-icon') && !runtimeJs.includes('>arrow_upward<'), 'back-to-top control uses an inline SVG instead of a font ligature');
assert(!coreJs.includes('lux-tawk-placeholder') && !/https:\/\/embed\.tawk\.to\//.test(coreJs), 'critical runtime excludes optional chat UI and third-party loading');
assert(/script\.src = "https:\/\/embed\.tawk\.to\/6ab9ba439050213448937638\/1k3inv6m0";/.test(chatJs), 'on-demand chat script loads the Luxureat Tawk.to widget');
assert(chatJs.includes('lux-chat-greeting') && chatJs.includes('data-lux-chat-open') && chatJs.includes('luxureat_chat_greeting_shown'), 'local bilingual greeting appears only on the first page of a browsing session');
assert(!chatJs.includes('pointerover') && !chatJs.includes('focusin'), 'Tawk only connects after an explicit chat click');
assert(chatJs.includes('document.referrer') && chatJs.includes('navigationType === "navigate"'), 'a new external or direct visit can show the local greeting again');
assert(runtimeJs.includes('lux-tawk-placeholder') && runtimeJs.includes('openWhenReady') && runtimeJs.includes('window.Tawk_API.maximize'), 'an immediate local chat launcher hands queued clicks to Tawk after it loads');
assert(runtimeJs.includes('viewBox="0 0 800 800"') && runtimeJs.includes('M400 26.2c-193.3'), 'instant launcher uses the same round chat-bubble glyph as the live Tawk launcher');
assert(runtimeJs.includes('set("left", edge)') && runtimeJs.includes('scale(.9333333333)') && runtimeJs.includes('transform-origin", "left bottom'), 'Tawk.to launcher is bottom-left and horizontally aligned with the 56px back-to-top control');
assert(runtimeJs.includes('button.tawk-button.tawk-button-small.tawk-text-left') && runtimeJs.includes('background: #e5e5e5 !important') && runtimeJs.includes('color: #000 !important'), 'Tawk.to suggested replies use a grey background with black text');
assert(runtimeJs.includes('.tawk-message-preview .tawk-suggested-messages-option') && runtimeJs.includes('justify-content: flex-start !important'), 'Tawk.to preview greeting and suggested replies share a left edge');
assert(runtimeJs.includes('frame.parentElement?.id === "max-widget"') && runtimeJs.includes('set("bottom", `calc(${edge} + 68px)`)'), 'Tawk.to desktop chat window opens above the bottom-left launcher');
assert(runtimeJs.includes('.tawk-min-chat-icon-down') && runtimeJs.includes('12.8571429px'), 'Tawk.to solid collapse glyph visually matches the narrower back-to-top chevron');
assert(!runtimeJs.includes('luxureat_checkout') && !runtimeJs.includes('LuxureatCheckout') && !runtimeJs.includes('add_to_cart'), 'checkout handoff and purchase analytics are removed');
assert(!runtimeJs.includes('link.rel = "prefetch"'), 'document navigation must not consume speculative prefetch responses');
assert(!runtimeJs.includes('requestIdleCallback'), 'runtime scripts avoid downloading every linked page during idle time');
assert(runtimeJs.includes('video[data-lux-autoplay]') && !runtimeJs.includes('luxVideoPreloadObserver') && runtimeJs.includes('disablePictureInPicture'), 'runtime scripts wait for video visibility and suppress native media controls');
assert(runtimeJs.includes('const pageHref =') && runtimeJs.includes('location.pathname.endsWith(".html")') && runtimeJs.includes('`/en/${slug}/`'), 'runtime navigation keeps static links relative and WordPress links root-based');
assert(runtimeJs.includes('aria-pressed'), 'runtime scripts updates pressed states for caviar toolbar buttons');
assert(runtimeJs.includes('.hidden ='), 'runtime scripts hides filtered-out caviar product cards');

const productDataJs = read(path.join(themeDir, 'assets/data/products.js'));
assert(productDataJs.includes('window.LUXUREAT_PRODUCT_DATA'), 'product data is separated into assets/data/products.js');
assert(productDataJs.includes('products[`zh-${slug}`]') && productDataJs.includes('products[`en-${slug}`]'), 'product data file builds bilingual product records');
assert(productDataJs.includes('white-truffle-oil-60ml') && productDataJs.includes('winter-black-truffle-juice-350ml'), 'bilingual product records cover the registered Appennino catalogue');
assert(productDataJs.includes('const productImageOrder = [2, 1, 4, 3, 6, 7, 5, 8, 9, 11, 10, 13, 12, 16, 14, 15, 18, 19, 20, 17, 23, 21, 22, 24]') && productDataJs.includes('priceLabel: "PRICE"'), 'Appennino catalogue maps 24 Italian-labelled mockups by product and uses PRICE labels');
assert(productDataJs.includes('categories: index < 4 ? ["truffle", "olive-oil"] : ["truffle"]'), 'Appennino catalogue assigns PDF rows 1-4 to both truffle and olive-oil categories');
assert(runtimeJs.includes('暂无可浏览的相关产品') && runtimeJs.includes('No matching products are listed') && runtimeJs.includes('Ask about availability'), 'bilingual empty product states offer an inquiry');
const articleDataJs = read(path.join(themeDir, 'assets/data/journal.js'));
assert(articleDataJs.includes('window.LUXUREAT_ARTICLE_DATA') && articleDataJs.includes('media/journal'), 'journal data is separated into assets/data/journal.js');
assert(!walk(themeDir).some((file) => /\.(php|css|js)$/i.test(file) && /googleusercontent|transparenttextures/.test(read(file))), 'theme uses local image assets instead of external prototype image URLs');

const integrationCss = read(path.join(themeDir, 'integration.css'));
assert(integrationCss.includes('video[data-lux-autoplay]::-webkit-media-controls-overlay-play-button'), 'background videos hide native overlay play controls');
assert(integrationCss.includes('.lux-product-registration-line') && integrationCss.includes('color: #004b47'), 'product registration metadata uses the requested deep green');
assert(integrationCss.includes('.lux-event-thumbnails button.is-active'), 'active event thumbnails receive an enlarged visual state');
assert(integrationCss.includes('repeat(auto-fit, minmax(min(100%, 380px), 1fr))') && integrationCss.includes('contain: paint'), 'product cards stay contained and adjacent carousel slides are clipped');
assert(integrationCss.includes('align-items: stretch') && integrationCss.includes('.lux-home-hero') && integrationCss.includes('min-height: 90svh'), 'product actions align and mobile home content expands without clipping');
assert(integrationCss.includes('.lux-event-reader-article > figure img') && integrationCss.includes('object-fit: contain'), 'mobile event articles keep the complete poster centered');
assert(integrationCss.includes('.lux-wp-page-brand img') && integrationCss.includes('.lux-wp-page-content'), 'generic WordPress pages keep their branded shell and layout');
assert(!integrationCss.includes('.lux-account-modal') && !integrationCss.includes('.woocommerce-MyAccount-navigation') && !integrationCss.includes('.lux-account-dashboard'), 'consumer account modal and WooCommerce account styles are removed');
assert(integrationCss.includes('--lux-zh-headline: "KingHwa Old Song Site"') && integrationCss.includes('--lux-zh-body: "LuxurEat ZhiSong Site"') && !integrationCss.includes('KingHwaOldSong-complete.ttf'), 'Chinese typography does not use the site-wide KingHwa and ZhiSong subsets');
assert(integrationCss.includes('[data-caviar-grid].is-list'), 'integration.css defines the caviar list view layout');
assert(integrationCss.includes('[data-caviar-item][hidden]'), 'integration.css hides filtered caviar product cards reliably');
assert(integrationCss.includes('.lux-sort-menu'), 'integration.css styles the sort menu');
assert(integrationCss.includes('.lux-back-to-top'), 'integration.css styles the back-to-top button');
assert(integrationCss.includes('.lux-tawk-placeholder') && integrationCss.includes('background: #9df5ec') && integrationCss.includes('color: #000'), 'instant chat launcher matches the Tiffany-blue and black Tawk design');
assert(integrationCss.includes('.lux-chat-greeting') && integrationCss.includes('.lux-chat-greeting-close'), 'local chat greeting is styled with an accessible close control');
assert(integrationCss.includes('.lux-reader'), 'integration.css styles the shared reading container');
assert((integrationCss.match(/width: 72px;/g) || []).length >= 2 && (integrationCss.match(/height: 38px;/g) || []).length >= 2, 'reader and product Back/Close controls keep one bilingual desktop/mobile size');
assert(integrationCss.includes('@media (max-width: 720px)') && integrationCss.includes('.lux-menu {\n    width: 72px;\n    height: 38px;'), 'mobile Menu uses the same 72 by 38 control size as Back and Close');
assert(integrationCss.includes('font: 700 12px/1 var(--lux-page-heading)') && (integrationCss.match(/letter-spacing: \.12em;/g) || []).length >= 2 && (integrationCss.match(/text-transform: uppercase;/g) || []).length >= 2, 'reader Back/Close typography matches the product detail controls');
assert(integrationCss.includes('.lux-reader-back { left: 14px; }') && integrationCss.includes('.lux-reader-close { right: 14px; margin-left: 0; }'), 'mobile reader Back/Close positions match the product detail controls');
assert((integrationCss.match(/border-width: \.5px;/g) || []).length >= 2 && (integrationCss.match(/outline: none;/g) || []).length >= 2 && (integrationCss.match(/box-shadow: inset 0 0 0 1px #101010;/g) || []).length >= 2 && integrationCss.includes('.lux-product-close:active { transform: none; }') && integrationCss.includes('.lux-reader-close:active { transform: none; }'), 'Close controls keep their size while showing a fine outer line and an attached inset interaction stroke');
assert(integrationCss.includes('.lux-product-detail'), 'integration.css styles the shared product-detail view');
assert(integrationCss.includes('.lux-product-gallery'), 'integration.css styles product image galleries');
assert(!integrationCss.includes('.lux-checkout-page') && integrationCss.includes('.lux-home-gifting-title'), 'obsolete checkout styling is removed while homepage editorial styling remains');
assert(!integrationCss.includes('.lux-product-qty'), 'product purchase quantity controls are removed');
assert(integrationCss.includes('.lux-product-recent-grid'), 'integration.css styles product-detail recommendation grids');
assert(integrationCss.includes('.lux-product-recent-nav') && integrationCss.includes('scrollbar-width: none'), 'integration.css hides recommendation scrollbars and styles arrow controls');
assert(integrationCss.includes('inset: 0 -86px auto'), 'recommendation arrows sit on both sides of the carousel');
assert(!integrationCss.includes('.lux-product-cart-state'), 'product-detail cart state styling is removed');
assert(integrationCss.includes('.lux-reader-panel::before') && integrationCss.includes('backdrop-filter: blur(16px)') && integrationCss.includes('border-bottom: 0'), 'integration.css gives reader and product headers glass blur without a divider line');
assert(integrationCss.includes('background: rgba(244,242,238,.82)'), 'reader header uses the light editorial glass layer');
assert(integrationCss.includes('.lux-reader-panel.is-at-top::before'), 'reader glass layer is hidden while the article is at the top');
assert(integrationCss.includes('.lux-reader-related-media:hover .lux-reader-related-cta') && integrationCss.includes('.lux-reader-related-cta:hover'), 'related article read buttons have hover interactions');
assert(integrationCss.includes('.lux-reader-archive-tabs') && integrationCss.includes('.lux-reader-archive-media'), 'journal archive uses the editorial grid with category tabs');
assert(integrationCss.includes('.lux-ceremony-copy'), 'ritual cards fade copy out before showing the reader CTA');
assert(integrationCss.includes('.lux-products-main'), 'product listing pages can align their hero directly under the fixed navigation');
assert(integrationCss.includes('.lux-reader-archive'), 'integration.css styles journal archive reader lists');
assert(integrationCss.includes('.lux-reader-layout') && integrationCss.includes('.lux-reader-cover') && integrationCss.includes('.lux-reader-quote'), 'integration.css styles magazine-style long-form reader articles');
assert(integrationCss.includes('.lux-dark-photo-block .lux-reader-cta'), 'integration.css centers reader detail buttons on dark photo cards');
assert(integrationCss.includes('.lux-product-panel::before'), 'integration.css gives product details a glass top layer');
assert(!integrationCss.includes('.lux-bag-item') && !integrationCss.includes('.lux-bag-summary') && !integrationCss.includes('.lux-bag-count'), 'dedicated bag page and header counter styling are removed');
assert(!integrationCss.includes('background: rgba(143,47,36,.08)'), 'remove actions do not add a tinted background on hover');
assert(integrationCss.includes('.lux-footprint-card'), 'integration.css styles global footprint cards');
assert(integrationCss.includes('.lux-footprint-card .lux-with-icon'), 'global footprint contact links receive mail and phone icons');
assert(integrationCss.includes('.lux-product-catalog [data-caviar-item] :is(.lux-product-quote-link, button[data-product-open])'), 'integration.css styles product-card actions equally');
assert(integrationCss.includes('.lux-product-catalog [data-caviar-item] :is(.lux-product-quote-link, button[data-product-open]):hover'), 'product-card actions share a hover treatment');
assert(integrationCss.includes('.lux-dark-photo-block'), 'integration.css provides reusable dark photo backgrounds');
assert(integrationCss.includes('.lux-full-bleed'), 'integration.css supports full-width dark photo sections');
assert(integrationCss.includes('.lux-hero-fade-both'), 'integration.css supports top-and-bottom hero fades');
assert(integrationCss.includes('.lux-card-photo'), 'integration.css supports dark photo card backgrounds');
assert(integrationCss.includes('font: 700 34px/1.1 var(--lux-page-heading)'), 'product-detail prices use a clearer non-hairline font');
assert(integrationCss.includes('.lux-footer-modal'), 'integration.css styles footer light-background modals');
assert(integrationCss.includes('max-height: calc(100dvh - 32px)') && integrationCss.includes('-webkit-overflow-scrolling: touch') && integrationCss.includes('touch-action: pan-y'), 'legal modals remain independently scrollable on mobile viewports');
assert(!integrationCss.includes('.lux-reader-layout .lux-reader-intro:first-letter'), 'article reader does not enlarge or recolor the first character');
assert(integrationCss.includes('.lux-reader-cta'), 'integration.css styles card reading hover calls to action');
assert(integrationCss.includes('transform: translate(-50%, -50%)') && integrationCss.includes('place-items: center'), 'reader detail buttons stay centered inside image cards');
assert(integrationCss.includes('font: 400 32px/1.12 var(--lux-page-heading)'), 'reader quote uses the current editorial display type');
assert(integrationCss.includes('.lux-footprint-stage:has(.lux-footprint-card:hover)') && integrationCss.includes('transform: scale(1.025)'), 'global footprint cards brighten the background and scale gently on hover');
assert(integrationCss.includes('aspect-ratio: 4 / 3'), 'journal archive images use a 4:3 ratio');
assert(integrationCss.includes('section:has(.lux-hero-fade-both)') && integrationCss.includes('border-bottom-color: transparent'), 'photo heroes hide divider lines while fading into the page background');
assert(integrationCss.includes('linear-gradient(to bottom, #131313 0%') && integrationCss.includes('transparent 100%)'), 'dark photo sections use page-color fade masks at their edges');
assert(integrationCss.includes('.lux-info-popover'), 'integration.css styles the frosted gift scenario popover');

const enRituals = read(path.join(themeDir, 'pages/en/recipe.php'));
assert(!enRituals.includes('style="opacity: 0;">Caviar should be served chilled'), 'English rituals temperature copy is visible');

const enGifting = read(path.join(themeDir, 'pages/en/cooperation.php'));
assert(zhGifting.includes('data-info-popover'), 'Chinese gifting page marks scenario info buttons');
assert(enGifting.includes('data-info-popover'), 'English gifting page marks scenario info buttons');
assert(zhGifting.includes('lux-collab-mosaic') && enGifting.includes('lux-collab-mosaic'), 'bilingual gifting pages include the contact image mosaic above partnership plans');
assert(zhGifting.includes('lux-channel-showcase') && enGifting.includes('lux-channel-showcase'), 'bilingual gifting pages include the channel-services showcase');
assert(!zhGifting.includes('立即获取企业画册') && !zhGifting.includes('咨询专属顾问'), 'Chinese gifting hero removes the requested CTA controls');
assert(!enGifting.includes('Explore Collections'), 'English gifting hero removes the matching CTA control');
assert(zhGifting.includes('lux-quote-form') && zhGifting.includes('提交报价需求'), 'Chinese gifting page provides the B2B quote form');
assert(enGifting.includes('lux-quote-form') && enGifting.includes('Submit Quote Request'), 'English gifting page provides the B2B quote form');
assert(integrationCss.includes('.lux-gift-grid > .group > div:last-child') && integrationCss.includes('margin-top: auto;'), 'desktop gifting cards align every Best for row on one baseline');
assert(zhGifting.includes('data-private-copy') && enGifting.includes('data-private-copy'), 'bilingual private-label copy exposes the bounded pointer interaction');
assert(!brandJs.includes('pointermove') && integrationCss.includes('#private-label [data-private-copy]') && integrationCss.includes('position: sticky'), 'private-label copy follows page scrolling with native bounded sticky positioning');
assert(zhGifting.includes('lux-inquiry-divider') && enGifting.includes('lux-inquiry-divider'), 'bilingual inquiry sections use the gold divider');
assert(!zhGifting.includes('>批发采购</strong>') && !zhGifting.includes('>进出口合作</strong>'), 'Chinese inquiry removes the two boxed cooperation options');

assert(!fs.existsSync(path.join(themeDir, 'pages/zh/bag.php')) && !fs.existsSync(path.join(themeDir, 'pages/en/bag.php')), 'dedicated bilingual bag pages are absent from the theme');
assert(integrationCss.includes('.lux-product-recent-media:hover > img') && integrationCss.includes('transform: scale(1.035);'), 'product-detail recommendation images enlarge gently on hover');
assert(runtimeJs.includes('data-buy-soon') && runtimeJs.includes('data-product-open="${luxEscapeProductHtml(key)}"'), 'product recommendations need buy and detail CTAs');
assert(runtimeJs.includes('价格请询价') && runtimeJs.includes('Price on request'), 'catalogue products need truthful price labels');

const zhJournal = read(path.join(themeDir, 'pages/zh/about-us.php'));
const enJournal = read(path.join(themeDir, 'pages/en/about-us.php'));
assert(zhJournal.includes('我们的使命与目标') && enJournal.includes('Our Mission &amp; Objectives'), 'bilingual about pages include the independent mission and objectives section');
assert(zhJournal.includes('面向年轻消费者') && zhJournal.includes('关爱银发消费者') && enJournal.includes('For Younger Consumers') && enJournal.includes('For Senior Consumers'), 'bilingual about pages include dedicated younger and senior consumer content');
assert(zhJournal.includes('本地运营主体') && enJournal.includes('local operating company'), 'bilingual about pages clarify LuxurEat China local operating status');
assert(zhJournal.includes('每款产品的具体特点应以相应产品说明为准') && enJournal.includes('must be verified in the relevant product information'), 'bilingual about pages qualify product and dietary characteristics');
assert(zhJournal.includes('about-china-operations.m4v') && zhJournal.includes('about-consumer-needs.m4v') && enJournal.includes('about-china-operations.m4v') && enJournal.includes('about-consumer-needs.m4v'), 'bilingual about pages use the compressed background videos');
const identityVideo = path.join(themeDir, 'assets/media/brand/about-china-operations.m4v');
const audienceVideo = path.join(themeDir, 'assets/media/brand/about-consumer-needs.m4v');
assert(fs.existsSync(identityVideo) && fs.statSync(identityVideo).size < 1.5 * 1024 * 1024, 'China identity background video stays below 1.5 MB');
assert(fs.existsSync(audienceVideo) && fs.statSync(audienceVideo).size < 1.5 * 1024 * 1024, 'consumer background video stays below 1.5 MB');
assert(integrationCss.includes('about-mission-rome.webp') && integrationCss.includes('var(--lux-zh-headline)'), 'about program backgrounds and requested display font are present');
assert(integrationCss.includes('[data-certification="OU Kosher"] .lux-cert-card-front img'), 'OU Kosher logo receives a visible dark-card treatment');
assert(runtimeJs.includes('video[data-lux-autoplay]') && runtimeJs.includes('luxVideoObserver'), 'background videos play only near the viewport');
assert(enJournal.includes('Our Story') && enJournal.includes('Brand Story') && enJournal.includes('From a recipe at an Italian family table'), 'English journal hero mirrors the Chinese brand-story content');
assert(zhJournal.includes('data-reader-open="zh-harvest"'), 'Chinese journal opens the harvest reader');
assert(enJournal.includes('data-reader-open="en-harvest"'), 'English journal opens the harvest reader');
assert(zhJournal.includes('data-reader-archive'), 'Chinese journal archive opens inside the shared reader');
assert(enJournal.includes('data-reader-archive'), 'English journal archive opens inside the shared reader');
assert(zhJournal.includes('lux-reader-card'), 'Chinese journal cards expose hover reader actions');
assert(enJournal.includes('lux-reader-card'), 'English journal cards expose hover reader actions');

const zhRituals = read(path.join(themeDir, 'pages/zh/recipe.php'));
assert(zhRituals.includes('data-reader-open="zh-recipe-truffle-eggs"'), 'Chinese rituals pairing cards open reader details');
assert(enRituals.includes('data-reader-open="en-recipe-truffle-eggs"'), 'English rituals pairing cards open reader details');
assert(zhRituals.includes('data-reader-open="zh-recipe-truffle-tagliolini"') && zhRituals.includes('data-reader-open="zh-recipe-truffle-ravioli"') && zhRituals.includes('data-reader-open="zh-recipe-black-truffle-risotto"'), 'Chinese rituals ceremony cards open reader details');
assert(zhRituals.includes("luxureat_static_url('zh/product'"), 'Chinese rituals shopping CTA links to products');
assert(enRituals.includes("luxureat_static_url('en/product'"), 'English rituals shopping CTA links to products');
assert(zhRituals.includes('食材购买') && zhRituals.includes('我们的产品') && !zhRituals.includes('>去购物<'), 'Chinese rituals shopping CTA uses the requested wording');
assert(enRituals.includes('Buy Ingredients') && enRituals.includes('Products') && !enRituals.includes('>Shop Now<'), 'English rituals shopping CTA mirrors the requested wording');
assert((zhRituals.match(/lux-dark-photo-block/g) || []).length >= 3, 'Chinese rituals ceremony cards use dark photo backgrounds');

assert(runtimeJs.includes('data-product-open="${luxEscapeProductHtml(key)}"') && productDataJs.includes('products[`zh-${slug}`]'), 'Chinese product card opens product details from product data');
assert(zhCaviar.includes("luxureat_static_url('zh/recipe'"), 'Chinese caviar ritual CTA links to rituals');
assert(zhCaviar.includes('lux-dark-photo-block'), 'Chinese caviar page uses dark photo backgrounds');
assert(zhCaviar.indexOf('从早餐、意式主食到甜点') > zhCaviar.indexOf('>食谱艺术</h3>') && zhCaviar.indexOf('从早餐、意式主食到甜点') < zhCaviar.indexOf('>探索食谱</a>'), 'Chinese recipe introduction stays between the recipe heading and CTA');
assert(zhCaviar.includes('我们的产品') && !zhCaviar.includes('鱼子酱系列'), 'Chinese product listing uses the requested series label');
assert(zhCaviar.includes('lux-products-main'), 'Chinese product listing hero starts flush below the fixed nav');
const enProducts = read(path.join(themeDir, 'pages/en/product.php'));
assert(enProducts.includes('Premium Products') && enProducts.includes('data-lux-caviar-controls'), 'English products page translates the Chinese product listing');
assert(enProducts.includes('lux-products-main'), 'English product listing hero starts flush below the fixed nav');
assert(runtimeJs.includes('data-product-open="${luxEscapeProductHtml(key)}"') && productDataJs.includes('products[`en-${slug}`]'), 'English product page renders registered product details from product data');
const productFixtures = JSON.parse(execFileSync('php', [path.resolve(import.meta.dirname, '../qa/render_product_fixtures.php'), themeDir], {encoding: 'utf8', maxBuffer: 8 * 1024 * 1024}));
for (const lang of ['zh', 'en']) {
  const productPages = path.join(themeDir, `pages/${lang}/product`);
  const files = fs.readdirSync(productPages).filter((file) => file.endsWith('.php'));
  assert(files.length === 60, `${lang} standalone product route count`);
  for (const file of files) {
    const route = read(path.join(productPages, file));
    assert(route.includes(`luxureat_render_product_detail('${lang}-${file.slice(0, -4)}', '${lang}')`) && !route.includes('<article'), `${lang}/${file} reads native WP product content without a bundled article fallback`);
    const html = productFixtures[`${lang}/${file}`];
    assert(typeof html === 'string', `${lang}/${file} has a renderer fixture`);
    const videoCount = (html.match(/assets\/media\/products\/videos\/[\w-]+\.mp4/g) || []).length;
    if (file.startsWith('truffelixir-')) {
      const elixirVideoCount = (html.match(/truffelixir\/videos\/[\w-]+\.mp4/g) || []).length;
      assert(videoCount === 0 && html.includes('TE-ELX-100-') && html.includes('is-mixed-media') && elixirVideoCount === (file.includes('tamarind') ? 2 : 5), `${lang}/${file} includes the matching supplied Elixir media`);
      continue;
    }
    if (file === 'tincaviar-packaging.php') {
      assert((html.match(/<option value=/g) || []).length === 14 && html.includes('tin-packing-form.pdf') && html.includes('tin-caviar-brochure.pdf') && html.includes('news-tincaviar-original-tins'), `${lang}/${file} exposes the supplied packaging formats, downloads and article link`);
      continue;
    }
    if (['amur.php', 'beluga.php', 'royal-baerii.php', 'royal-kaluga.php', 'royal-oscetra.php', 'russian-oscetra.php'].includes(file)) {
      const upperVideos = (html.match(/scenes\/caviar-upper-\d+\.mp4/g) || []).length;
      const lowerImages = new Set(html.match(/scenes\/caviar-story-\d+\.webp/g) || []).size;
      const galleryVideos = (html.match(/scenes\/caviar-gallery-\d+\.mp4/g) || []).length;
      const strip = html.match(/<div class="lux-product-showcase-videos[^>]*>(.*?)<\/div>/s)?.[1] || '';
      const pair = html.match(/<div class="lux-product-videos lux-elixir-story-videos"[^>]*>(.*?)<\/div>/s)?.[1] || '';
      assert((strip.match(/caviar-gallery-\d+\.mp4/g) || []).length === 5 && (pair.match(/caviar-upper-\d+\.mp4/g) || []).length === 2 && (html.match(/data-storage-image=/g) || []).length === 4, `${lang}/${file} puts the five-video strip, video pair and four-photo gallery in the corrected positions`);
      assert(videoCount === 0 && upperVideos === 2 && lowerImages === 4 && galleryVideos === 5 && html.includes('-cover.webp') && html.includes('luxureat-brochure.pdf'), `${lang}/${file} uses the three supplied media folders in their matching sections`);
      continue;
    }
    assert(html.includes('lux-product-showcase-videos') && [5, 7].includes(videoCount), `${lang}/${file} adds related scenes to match description width and retains the original pair`);
  }
}
assert(enProducts.includes("luxureat_static_url('en/recipe'"), 'English products ritual CTA links to rituals');
const recipeFixtures = JSON.parse(execFileSync('php', [path.resolve(import.meta.dirname, '../qa/render_recipe_fixtures.php'), themeDir], {encoding: 'utf8', maxBuffer: 4 * 1024 * 1024}));
for (const lang of ['zh', 'en']) {
  const recipeDir = path.join(themeDir, 'pages', lang, 'recipe');
  for (const file of fs.readdirSync(recipeDir)) {
    const route = read(path.join(recipeDir, file));
    assert(route.includes(`luxureat_cms_detail('${lang}-recipe-${file.slice(0, -4)}', '${lang}', 'recipe')`) && !route.includes('<article'), `${lang}/${file} reads native WP recipe content without a bundled article fallback`);
    const html = recipeFixtures[`${lang}/${file}`];
    assert(typeof html === 'string', `${lang}/${file} has a native media fixture`);
    const extra = html.match(/<div class="lux-recipe-extra-videos">([\s\S]*?)<\/div>/)?.[1] || '';
    assert([2, 3, 4, 5].includes((extra.match(/<video /g) || []).length), `${lang}/${file} adds related recipe clips`);
    assert(html.indexOf('lux-recipe-video') < html.indexOf('lux-recipe-extra-videos'), `${lang}/${file} keeps original video above added clips`);
    assert((extra.match(/data-lux-autoplay muted loop playsinline/g) || []).length >= 2 && !/\ssrc=|\sautoplay\s/.test(extra) && extra.includes('preload="none"'), `${lang}/${file} added clips defer transfer and autoplay silently when visible`);
  }
}
const zhCertification = read(path.join(themeDir, 'pages/zh/certification.php'));
const enCertification = read(path.join(themeDir, 'pages/en/certification.php'));
assert(enCertification.includes('Quality &amp; Certification') && enCertification.includes('Responsible Sourcing &amp; Global Compliance'), 'English certification page mirrors the Chinese certification page');
assert(zhCertification.includes('lux-cert-capability') && enCertification.includes('lux-cert-capability'), 'bilingual certification pages include the dark quality capability grid');
assert(zhCertification.includes('lux-cert-network') && enCertification.includes('lux-cert-network'), 'bilingual certification pages include the global quality network story');
assert(zhCertification.includes('lux-cert-results') && enCertification.includes('lux-cert-results'), 'bilingual certification pages include the quality results gallery');
assert(zhCertification.includes('全球合作网络') && zhCertification.includes('品质验证') && zhCertification.includes('品质与合规') && !zhCertification.includes('GLOBAL NETWORK') && !zhCertification.includes('VERIFIED QUALITY') && !zhCertification.includes('QUALITY &amp; COMPLIANCE'), 'Chinese certification section labels are localized');
assert(zhCertification.includes('品牌信任') && zhCertification.includes('产品体验') && zhCertification.includes('本地落地') && zhCertification.includes('厨房验证') && zhCertification.includes('市场交流') && zhCertification.includes('共同标准'), 'Chinese certification network summarizes all six partnership images');
assert(enCertification.includes('Brand Trust') && enCertification.includes('Product Experience') && enCertification.includes('Local Execution') && enCertification.includes('Chef Validation') && enCertification.includes('Market Dialogue') && enCertification.includes('Shared Standards'), 'English certification network mirrors all six partnership keywords');
assert((zhCertification.match(/lux-cert-network-marks[\s\S]*?<\/div>/)?.[0].match(/<svg /g) || []).length === 6 && (enCertification.match(/lux-cert-network-marks[\s\S]*?<\/div>/)?.[0].match(/<svg /g) || []).length === 6, 'bilingual certification network keywords use six inline Lucide icons');
assert(!zhCertification.includes('aria-label="品质体系关键词"') && !enCertification.includes('aria-label="Quality system keywords"'), 'certification network no longer labels partnership imagery as certification acronyms');
assert(integrationCss.includes('.lux-collab-mosaic') && integrationCss.includes('.lux-channel-showcase') && integrationCss.includes('.lux-cert-results-gallery'), 'integration.css styles the new reference-composed responsive sections');
assert(zhCertification.includes('cert-capability-background.m4v') && enCertification.includes('cert-capability-background.m4v'), 'bilingual certification capability sections use the supplied optimized background video');
assert(zhCertification.includes('cert-quality-production.webp') && enCertification.includes('cert-quality-production.webp'), 'bilingual certification capability sections use the supplied truffle production photo');
assert(zhCertification.includes('data-cert-quote-carousel') && enCertification.includes('data-cert-quote-carousel'), 'bilingual certification network stories provide previous and next quote controls');
assert(integrationCss.includes('width: 100vw') && integrationCss.includes('.lux-cert-capability-overlay'), 'new editorial sections fill the page and the capability video has a dark overlay');
assert(enCertification.includes('ou-kosher-2026.png') && enCertification.includes('halal-2026.png') && enCertification.includes('vegan-2026.png'), 'English certification glossary uses the refreshed certification assets');
assert(zhCertification.includes('品牌与行业合作') && enCertification.includes('Brand &amp; Industry Partnerships'), 'bilingual certification pages name the Appennino section as a brand and industry partnership');
assert(zhCertification.includes('appennino/brcgs-certificate.pdf') && zhCertification.includes('appennino/fssc-22000-certificate.pdf') && zhCertification.includes('appennino/ifs-food-certificate.pdf'), 'Chinese partnership section links the three supplied Appennino certificates');
assert(enCertification.includes('appennino/brcgs-certificate.pdf') && enCertification.includes('appennino/fssc-22000-certificate.pdf') && enCertification.includes('appennino/ifs-food-certificate.pdf'), 'English partnership section links the three supplied Appennino certificates');
assert(zhCertification.includes('cert-quality-system.m4v') && enCertification.includes('cert-quality-system.m4v'), 'bilingual certification system sections use the compressed background film');
const certificationVideo = path.join(themeDir, 'assets/media/brand/cert-quality-system.m4v');
assert(fs.existsSync(certificationVideo) && fs.statSync(certificationVideo).size < 1.5 * 1024 * 1024, 'certification background film stays below 1.5 MB');
assert(integrationCss.includes('.lux-cert-system-overlay') && integrationCss.includes('rgba(92, 92, 90, .66)'), 'certification background film uses the requested neutral gray overlay');

const zhContact = read(path.join(themeDir, 'pages/zh/contact.php'));
assert(zhContact.includes('lux-dark-photo-block'), 'Chinese contact hero uses a dark photo background');
assert(zhContact.includes('意大利 • 美国 • 泰国 • 中国'), 'Chinese contact footprint localizes the requested countries');
assert(zhContact.includes('上海市闵行区') && zhContact.includes('联明路389号A栋 505室') && zhContact.includes('邮编: 201101'), 'Chinese contact HQ address is updated');
assert(zhContact.includes('lux-footprint-heading') && !zhContact.includes('<details class="lux-footprint-card'), 'Chinese contact footprint cards are expanded by default');
assert(zhContact.includes('Via Tuscania 9, 01028 Orte (VT)') && zhContact.includes('Legal Office: Via Tiberina km 9.2, 00060 Riano (RM)') && zhContact.includes('605 Center Rd Apt A203') && zhContact.includes('Everett, WA 98204, USA') && zhContact.includes('11 Narathiwat Ratchanakarin Soi 8, Thung Wat Don, Sathon, Bangkok 10120, Thailand'), 'Chinese global footprint keeps Italy, United States, and Thailand addresses in English');
assert((zhContact.match(/lux-country-icon/g) || []).length === 4 && zhContact.includes('d="M8 2h8l-1 7') && zhContact.includes('d="m12 2 3.1 6.3') && zhContact.includes('d="M12 17c-3-3') && zhContact.includes('d="m6 8 6-5 6 5"'), 'Chinese contact footprint uses country-specific icons');
assert(zhContact.includes('info@truffleat.com') && zhContact.includes('tel:+393515111273') && hasExactHref(zhContact, 'https://www.truffleat.com'), 'Chinese contact Italy card restores its regional contacts');
assert(zhContact.includes('info@luxureat.com') && zhContact.includes('tel:+14256266318'), 'Chinese contact United States card restores its regional contacts');
assert(zhContact.includes('info@truffle.co.th') && zhContact.includes('tel:+6626799441') && hasExactHref(zhContact, 'https://wa.me/66811331337'), 'Chinese contact Thailand card restores its regional contacts');
assert(hasExactHref(zhContact, 'mailto:china@luxureat.com') && hasExactHref(zhContact, 'mailto:roberto@ugolinigroup.com') && zhContact.includes('tel:+8615721452475'), 'Chinese contact China card routes each displayed email to itself');
assert((zhContact.match(/lux-footprint-role/g) || []).length === 4, 'Chinese global footprint explains each regional function');
const enContact = read(path.join(themeDir, 'pages/en/contact.php'));
assert(enContact.includes('Global Presence') && enContact.includes('Italy') && enContact.includes('Thailand') && enContact.includes('China'), 'English contact footprint lists the requested countries');
assert(zhContact.includes('contact-partnership-dining.webp') && zhContact.includes('LuxurEat（露意膳）泰国团队') && zhContact.includes('曼谷 · 泰国') && zhContact.includes('上海 · 中国'), 'Chinese contact team stories keep the dining image and use the Thailand and China locations');
assert(enContact.includes('contact-partnership-dining.webp') && enContact.includes('LuxurEat (露意膳) Thailand Team') && enContact.includes('Bangkok · Thailand') && enContact.includes('Shanghai · China'), 'English contact team stories keep the dining image and mirror the Thailand and China locations');
assert(enContact.includes('Truffleat Srl') && enContact.includes('Luxureat LLC') && enContact.includes('Truffleat Co., Ltd') && enContact.includes('LuxurEat (露意膳) Trading Co., Ltd.'), 'English contact footprint uses the requested entities');
assert(enContact.includes('lux-footprint-heading') && !enContact.includes('<details class="lux-footprint-card'), 'English contact footprint cards are expanded by default');
assert(enContact.includes('info@truffleat.com') && enContact.includes('info@luxureat.com') && enContact.includes('info@truffle.co.th'), 'English contact page restores the regional contacts');
assert(hasExactHref(enContact, 'mailto:china@luxureat.com') && hasExactHref(enContact, 'mailto:roberto@ugolinigroup.com'), 'English contact China card routes each displayed email to itself');
assert((enContact.match(/lux-footprint-role/g) || []).length === 4, 'English global footprint explains each regional function');
assert(zhContact.includes('lux-footprint-video-strip') && enContact.includes('lux-footprint-video-strip'), 'bilingual contact pages place the footprint film in its own container below the four cards');
assert(zhContact.indexOf('lux-footprint-video-strip') > zhContact.lastIndexOf('lux-footprint-card') && enContact.indexOf('lux-footprint-video-strip') > enContact.lastIndexOf('lux-footprint-card'), 'the footprint film follows rather than replaces the location cards');
const footprintVideo = path.join(themeDir, 'assets/media/brand/contact-global-footprint.m4v');
assert(fs.existsSync(footprintVideo) && fs.statSync(footprintVideo).size < 1.5 * 1024 * 1024, 'global footprint background film stays below 1.5 MB');
assert(integrationCss.includes('.lux-footprint-video-fade') && integrationCss.includes('rgba(7, 7, 7, .30)') && integrationCss.includes('#070707 100%'), 'footprint film stays visible and blends into the footer color');
assert(integrationCss.includes('#global-footprint') && integrationCss.includes('padding-bottom: 0 !important') && integrationCss.includes('brightness(.96)'), 'footprint film meets the footer without a gap and remains slightly brighter');
assert(zhContact.includes('让我们共同开拓中国高端食品市场') && enContact.includes('Let Us Grow China’s Premium Food Market Together'), 'bilingual full-width footprint film carries the centered market-development message');
assert(zhContact.includes('contact-market-logo.png') && enContact.includes('contact-market-logo.png') && integrationCss.includes('.lux-footprint-video-logo'), 'bilingual footprint films show the supplied LuxurEat logo above the centered message');
assert(integrationCss.includes('#mission-objectives .lux-about-program-overlay') && integrationCss.includes('rgba(8, 12, 12, .48)') && integrationCss.includes('border-top: 0'), 'mission section keeps the seam closed with a lighter translucent overlay');
assert(zhContact.includes('placeholder="请输入您的电子邮箱"') && enContact.includes('placeholder="Enter your email address"'), 'bilingual contact forms use localized email prompts');
assert(zhContact.includes('lux-contact-network-thumb') && enContact.includes('lux-contact-network-thumb'), 'bilingual contact pages use the global-network business image');
assert((zhContact.match(/lux-contact-service-thumb/g) || []).length === 3 && (enContact.match(/lux-contact-service-thumb/g) || []).length === 3, 'all three bilingual contact thumbnails expose the shared interaction');
assert(zhGifting.includes('luxureat-contact-qr-transparent.webp') && enGifting.includes('luxureat-contact-qr-transparent.webp'), 'bilingual gifting pages use the transparent overseas contact QR code');
assert(zhGifting.includes('luxureat-domestic-contact-qr-transparent.webp') && enGifting.includes('luxureat-domestic-contact-qr-transparent.webp'), 'bilingual gifting pages use the transparent domestic contact QR code');
assert(zhGifting.includes('海外联系') && zhGifting.includes('国内联系') && enGifting.includes('Overseas Contact') && enGifting.includes('Domestic Contact'), 'bilingual gifting QR codes have clear contact-region labels');
assert(!enGifting.includes('View Large Image') && (enGifting.match(/View Full Size/g) || []).length === 8, 'English partnership cases use the requested full-size hover label');
assert((zhGifting.match(/查看详情/g) || []).length === 8 && !zhGifting.includes('查看原文'), 'Chinese partnership cases use the requested details label');
assert((enGifting.match(/View Details/g) || []).length === 8 && !enGifting.includes('Read Source'), 'English partnership cases use the matching details label');
assert(!enJournal.includes('Read Details') && enJournal.includes('View Details'), 'English journal uses View Details consistently');
assert(runtimeJs.includes('event.target.closest(".lux-reader-media")?.querySelector("[data-reader-open]")'), 'reader images open details from their full clickable area');
for (const href of [
  'https://truffleat.com/franchising-di-hotel-e-ristoranti/',
  'https://truffleat.com/franchising-di-ristoranti-sulla-nave-da-crociera/',
  'https://truffleat.com/franchising-di-bar-e-ristoranti/',
  'https://truffleat.com/franchising-di-cibo-di-strada/',
  'https://truffleat.com/franchising-di-ristoranti-in-aeroporto/',
  'https://truffleat.com/franchising-di-ristoranti-alla-stazione-ferroviaria/',
  'https://truffleat.com/franchising-di-ristoranti-al-casino/',
]) {
  assert(zhGifting.includes(href) && enGifting.includes(href), `bilingual partnership cases link to ${href}`);
}
assert(zhGifting.includes('特色经营') && enGifting.includes('Specialty Operations') && zhGifting.includes('specialty-operation.webp') && enGifting.includes('specialty-operation.webp'), 'bilingual partnership cases use the requested specialty-operation title and image');
assert(integrationCss.includes('grid-template-rows: auto 1fr auto') && integrationCss.includes('min-height: 182px'), 'China partnership columns align their headings, dividers, QR codes, and contact details');
assert(integrationCss.includes('.lux-home-gifting-image img:nth-child(3)') && integrationCss.includes('z-index: 6'), 'the requested homepage partnership photo stays above the collage');
for (const [selector, background] of [
  ['#selected-products', 'radial-gradient('],
  ['.lux-home-market-system', 'var(--lux-home-bg, none)'],
  ['.lux-home-why', 'radial-gradient('],
  ['.lux-home-gifting', 'repeating-linear-gradient('],
]) {
  assert(integrationCss.split(selector + ' {').slice(1).some((block) => block.split('}')[0].includes(background)), selector + ' preserves its live homepage background');
}
assert((integrationCss.match(/\{/g) || []).length === (integrationCss.match(/\}/g) || []).length, 'shared stylesheet has balanced rule blocks');
assert(integrationCss.includes('rotateY(0deg) translateZ(1px)') && integrationCss.includes('-webkit-transform: rotateY(180deg) translateZ(1px)'), 'certification card faces remain isolated during English and Chinese flips');
assert(hasExactHref(zhGifting, 'mailto:china@luxureat.com') && hasExactHref(zhGifting, 'mailto:roberto@ugolinigroup.com') && hasExactHref(enGifting, 'mailto:china@luxureat.com') && hasExactHref(enGifting, 'mailto:roberto@ugolinigroup.com'), 'bilingual gifting contact block routes each displayed email to itself');
assert(zhGifting.includes('mailto:roberto@ugolinigroup.com?subject=') && enGifting.includes('mailto:roberto@ugolinigroup.com?subject='), 'bilingual generic gifting email actions default to Roberto');
assert(zhGifting.includes('诚邀中国经销与') && enGifting.includes('Invitation to Chinese Distribution'), 'bilingual gifting pages lead with distribution and channel partners in China');
assert(zhGifting.includes('直接进口产品') && enGifting.includes('imports products directly into China'), 'bilingual gifting pages clarify China direct-import operations');
assert(!zhGifting.includes('拥有食品进口资质') && !enGifting.includes('food-import qualifications'), 'China partnership no longer requires partners to act as the importer');

const zhHome = read(path.join(themeDir, 'pages/zh/index.php'));
const enHome = read(path.join(themeDir, 'pages/en/index.php'));
assert([zhHome, enHome].every((home) => !/<link\b[^>]+rel="stylesheet"[^>]+media="print"/.test(home)), 'bilingual homepages apply final layout styles before painting');
assert(!zhHome.includes('embed.tawk.to') && !enHome.includes('embed.tawk.to'), 'bilingual pages do not connect to chat before user intent');
assert(['EXPLORE LUXUREAT / 探索露意膳', 'CURATED SELECTION / 品质精选', 'HOW WE WORK / 合作流程'].every((label) => zhHome.includes(label)) && !zhHome.includes('CHINA PARTNERSHIP / 渠道合作') && !zhHome.includes('REAL PARTNERSHIP / 真实合作现场'), 'Chinese homepage removes the two partnership kickers');
assert(!zhHome.includes('OUR VALUES / 品牌根基') && !zhHome.includes('为卓越风味打造的') && !zhHome.includes('从意大利家族餐桌上的一份食谱'), 'Chinese homepage values section omits its introductory copy');
const homeSections = ['id="meet-us"', 'id="services-overview"', 'id="selected-products"', 'id="italian-food-culture"', 'id="maison-overview"', 'class="lux-home-advantages"', 'id="market-system"', 'class="lux-home-global-reach"', 'id="brand-timeline"', 'class="lux-home-partnership-continuum"'];
assert(homeSections.map((marker) => zhHome.indexOf(marker)).every((position, index, positions) => position >= 0 && (index === 0 || position > positions[index - 1])) && !zhHome.includes('lux-home-promises') && !zhHome.includes('lux-home-maison-details') && !zhHome.includes('Who We Are / 品牌概览') && !zhHome.includes('品味的奢华——'), 'Chinese homepage keeps its original section order with events directly after the hero');
assert(homeSections.map((marker) => enHome.indexOf(marker)).every((position, index, positions) => position >= 0 && (index === 0 || position > positions[index - 1])) && !enHome.includes('lux-home-promises'), 'English homepage keeps its original section order with events directly after the hero');
assert(zhHome.indexOf('class="lux-home-maison-reach"') > zhHome.indexOf('id="market-system"') && zhHome.indexOf('class="lux-home-maison-reach"') < zhHome.indexOf('class="lux-home-global-reach"'), 'Chinese homepage puts global offices at the bottom of the values section');
assert(enHome.indexOf('class="lux-home-maison-reach"') > enHome.indexOf('id="market-system"') && enHome.indexOf('class="lux-home-maison-reach"') < enHome.indexOf('class="lux-home-global-reach"') && !enHome.includes('BRAND FOUNDATION / OUR VALUES') && !enHome.includes('lux-home-maison-intro'), 'English homepage matches the Chinese overview and values layout');
assert(enHome.includes('lux-selected-products-kicker">Recommended For You</span>'), 'English homepage uses the requested recommendation kicker');
assert(integrationCss.includes('#selected-products > .grid > .group::before') && integrationCss.includes('font: 600 14px/1 var(--lux-page-heading);'), 'homepage product-type labels match the rendered shop CTA font size');
assert(integrationCss.includes('.lux-partnership-cases-grid article {') && integrationCss.includes('flex-direction: column;') && integrationCss.includes('margin-top: auto;') && integrationCss.includes('padding-top: 20px;'), 'partnership case detail links align to the bottom of each card');
assert(zhHome.includes('data-home-timeline') && enHome.includes('data-home-timeline'), 'bilingual homepages include the partnership history timeline');
assert((zhHome.match(/data-timeline-step/g) || []).length === 4 && (enHome.match(/data-timeline-step/g) || []).length === 4, 'bilingual homepage timelines provide four matching milestones');
assert(runtimeJs.includes('data-home-timeline') && runtimeJs.includes('data-cert-quote-carousel'), 'core runtime drives timeline image transitions and certification quote controls');
assert(runtimeJs.includes('initLuxScrollReveal') && runtimeJs.includes('"body > section"') && runtimeJs.includes('"main section"') && runtimeJs.includes('target.classList.toggle("is-in-view", isIntersecting)') && runtimeJs.includes('rootMargin: "0px 0px -8%", threshold: 0') && runtimeJs.includes('prefers-reduced-motion: reduce'), 'one shared observer covers tall inner-page sections with reversible, reduced-motion-safe scroll reveals');
assert(runtimeJs.includes('if (document.querySelector(".lux-products-main")) return;'), 'product listing pages opt out of the global scroll reveal');
assert(integrationCss.includes('.lux-scroll-reveal {') && integrationCss.includes('translate: 0 12px;') && integrationCss.includes('transition: opacity .38s ease-out, translate .38s'), 'scroll reveals use compositor-friendly opacity and translate transitions');
assert(['20+</strong><span>年行业经验', '4</strong><span>个全球办公室', '7K+</strong><span>满意客户'].every((value) => zhHome.includes(value)) && ['20+</strong><span>Years of Expertise', '4</strong><span>Global Offices', '7K+</strong><span>Satisfied Clients'].every((value) => enHome.includes(value)) && runtimeJs.includes('if (intersectionRatio >= .35) animate();') && !runtimeJs.includes('counter.textContent = "0"'), 'homepage counters show their real values before JavaScript and keep them while offscreen');
assert(runtimeJs.includes('grid.scrollTo({ left: 0, behavior: "auto" })') && runtimeJs.includes('grid.scrollTo({ left: limit, behavior: "smooth" })') && runtimeJs.includes('grid.scrollTo({ left: 0, behavior: "smooth" })') && runtimeJs.includes('entry.intersectionRatio >= .25'), 'partnership scroller runs from left to right and returns left on every viewport entry');
assert(integrationCss.includes('.lux-home-timeline-visual') && integrationCss.includes('position: sticky'), 'homepage timeline keeps its image gallery visible while milestones scroll');
assert(zhHome.includes('lux-home-maison-media') && enHome.includes('lux-home-maison-media') && zhHome.includes('home-maison-sturgeon-background.webp') && enHome.includes('home-maison-sturgeon-background.webp'), 'bilingual home overview sections use the isolated sturgeon background image');
const maisonBackground = path.join(themeDir, 'assets/media/brand/home-maison-sturgeon-background.webp');
assert(fs.existsSync(maisonBackground) && fs.statSync(maisonBackground).size < 900 * 1024, 'home overview background image stays below 900 KB');
assert(integrationCss.includes('.lux-home-maison-overlay') && integrationCss.includes('rgba(4, 7, 7, .84)') && integrationCss.includes('.lux-home-maison-inner'), 'home overview image has a black contrast overlay limited to its own section');
const latestEventJs = read(path.join(themeDir, 'assets/js/events.js'));
const eventDataJs = read(path.join(themeDir, 'assets/data/events.js'));
assert(zhHome.includes('data-latest-event'), 'Chinese home has the latest event mount point');
assert(latestEventJs.includes('LUXUREAT_EVENT_DATA') && !latestEventJs.includes('marca-china-2026.jpeg'), 'latest event script renders shared event data without duplicated content');
assert(eventDataJs.includes('marca-china-2026') && fs.existsSync(path.join(themeDir, 'assets/media/events/marca-china-2026.png')), 'theme includes shared event data and its article image');
assert(['caviar', 'truffle', 'olive-oil'].every((category) => zhHome.includes(`luxureat_static_url('zh/product', '?category=${category}#product-catalogue')`)), 'Chinese home shop CTAs open all three product series');
assert(['caviar', 'truffle', 'olive-oil'].every((category) => enHome.includes(`luxureat_static_url('en/product', '?category=${category}#product-catalogue')`)), 'English home shop CTAs open all three product series');
assert(enHome.includes("luxureat_static_url('en/product'"), 'English navigation exposes the products page');
assert(enHome.includes('>Certification</a>') && !enHome.includes('>Quality &amp; Certification</a>'), 'English navigation uses the concise Certification label');
assert(zhGifting.indexOf("luxureat_static_url('zh/certification'") < zhGifting.indexOf("luxureat_static_url('zh/cooperation'"), 'Chinese nav puts certification before gifting');
assert(zhGifting.includes('data-contact-form') && zhGifting.includes('name="inquiry_type"'), 'Chinese gifting quote form is connected to the contact workflow');
assert(zhHome.includes('小红书') && zhHome.includes('data-footer-modal="wechat"') && zhHome.includes('微博'), 'Chinese footer exposes localized social actions');
assert(enHome.includes('Rednote') && enHome.includes('WeChat') && enHome.includes('Weibo'), 'English footer exposes social actions');
assert(['rednote.svg', 'wechat.svg', 'douyin.svg', 'weibo.svg'].every((icon) => zhHome.includes(`media/social/${icon}`) && enHome.includes(`media/social/${icon}`)), 'bilingual footers use all four supplied social SVG icons');
assert(zhHome.includes('© 2026 LuxurEat（露意膳）｜露意膳（上海）贸易有限公司 版权所有 ｜ 统一社会信用代码：91310000MAERED2X1W'), 'Chinese footer keeps the copyright and social credit code on one line');
assert(enHome.includes('© 2026 LuxurEat (露意膳)｜LuxurEat (Shanghai) Trading Co., Ltd. All Rights Reserved ｜ Unified Social Credit Code: 91310000MAERED2X1W'), 'English footer mirrors the one-line company copyright');
assert(hasExactHref(zhHome, 'https://xhslink.com/m/AfATtrqiQvu') && hasExactHref(zhHome, 'https://v.douyin.com/9H5RI6LEdaU'), 'Chinese footer uses the updated Rednote and Douyin links');
assert(hasExactHref(enHome, 'https://xhslink.com/m/AfATtrqiQvu') && hasExactHref(enHome, 'https://v.douyin.com/9H5RI6LEdaU'), 'English footer uses the updated Rednote and Douyin links');
assert(hasExactHref(zhHome, 'mailto:china@luxureat.com') && hasExactHref(zhHome, 'mailto:roberto@ugolinigroup.com') && zhHome.includes('tel:+8615721452475'), 'Chinese footer routes each displayed email to itself');
assert(hasExactHref(enHome, 'mailto:china@luxureat.com') && hasExactHref(enHome, 'mailto:roberto@ugolinigroup.com') && enHome.includes('tel:+8615721452475'), 'English footer routes each displayed email to itself');
assert(!zhHome.includes('?cc=') && !enHome.includes('?cc='), 'bilingual footer email links do not add a CC recipient');
assert(zhHome.includes('data-newsletter-form') && enHome.includes('data-newsletter-form'), 'bilingual pages include the footer newsletter form');
const themeFunctions = read(path.join(themeDir, 'functions.php'));
assert(themeFunctions.includes('luxureat_static_newsletter_ajax') && themeFunctions.includes("wp_ajax_nopriv_luxureat_newsletter"), 'theme exposes the verified newsletter endpoint');

assert(fs.existsSync(zipFile), 'theme zip exists');
if (fs.existsSync(zipFile)) {
  try {
    const entries = execFileSync('unzip', ['-Z1', zipFile], { encoding: 'utf8' })
      .split('\n')
      .filter(Boolean);
    assert(entries.includes('luxureat-static/style.css'), 'zip contains luxureat-static/style.css');
    assert(entries.includes('luxureat-static/.htaccess'), 'zip contains static asset cache rules');
    assert(entries.includes('luxureat-static/index.php'), 'zip contains luxureat-static/index.php');
    assert(entries.includes('luxureat-static/functions.php'), 'zip contains luxureat-static/functions.php');
    assert(entries.includes('luxureat-static/assets/media/brand/luxureat-logo.png'), 'zip contains logo asset');
    assert(entries.includes('luxureat-static/assets/media/brand/wechat-qr.webp'), 'zip contains WeChat QR asset');
    assert(entries.includes('luxureat-static/assets/media/brand/luxureat-domestic-contact-qr-transparent.webp'), 'zip contains the current domestic contact QR asset');
    assert(entries.includes('luxureat-static/assets/data/products.js'), 'zip contains product data asset');
    assert(entries.some((entry) => entry.startsWith('luxureat-static/assets/media/brand/')), 'zip contains local image assets');
    assert(!entries.some((entry) => entry.startsWith('__MACOSX/')), 'zip has no __MACOSX metadata');
  } catch (error) {
    failures.push(`zip can be inspected with unzip: ${error.message}`);
  }
}

for (const record of JSON.parse(read(path.join(themeDir, 'catalog-manifest.json'))).filter(record => ['caviar', 'truffle'].includes(record.topic))) {
  assert(record.seoTitle && record.seoTitle.length <= 70, `${record.id} WordPress sync needs a concise SEO title`);
}

if (failures.length) {
  console.error(`Theme verification failed with ${failures.length} issue(s):`);
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log(`Theme verification passed for ${themeDir}`);
