const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file));
const size = (file) => fs.statSync(path.join(root, file)).size;
const gzipSize = (file) => zlib.gzipSync(read(file), { level: 9 }).length;
const css = read("integration.css").toString();
const homeCritical = read("assets/css/home-critical.css").toString();
assert.match(homeCritical, /height:auto!important/);
assert.match(homeCritical, /flex-direction:row!important/);
assert.match(homeCritical, /width:auto!important/);
const core = read("assets/js/core.js").toString();
const chat = read("assets/js/chat.js").toString();
const homeEditorial = read("assets/css/home-editorial.css").toString();
assert.doesNotMatch(homeEditorial, /url\(["']\.\.\/media\/brand\/home-(?:selected-products-background|partnership-(?:real-)?parallax)/, "offscreen editorial backgrounds still download before the viewport loader");
assert.match(homeCritical, /content-visibility:auto/, "homepage containment waits for deferred CSS");
const htaccess = read(".htaccess").toString();
const ard = JSON.parse(read(".well-known/ard.json"));
assert.ok(Array.isArray(ard.entries) && ard.entries.length > 0, "ARD manifest has no entries");
for (const entry of ard.entries) {
  assert.ok(entry.identifier && entry.displayName && entry.type && entry.url, "ARD entry is missing a required field");
  assert.ok(Array.isArray(entry.representativeQueries) && entry.representativeQueries.length >= 2, "ARD entry lacks discovery queries");
}

assert.ok(size("assets/media/brand/luxureat-logo.png") <= 8 * 1024, "shared first-screen logo exceeds 8 KB");
assert.match(htaccess, /css\|js\|mjs\|ttf\|woff2/, "static TTF fonts do not receive the immutable cache lifetime");
assert.ok(size("assets/media/brand/home-hero-truffle-poster-lite-v2.webp") <= 9 * 1024, "homepage delivery poster exceeds 9 KB");
assert.ok(size("assets/media/brand/luxureat-logo-144.webp") <= 5 * 1024, "homepage delivery logo exceeds 5 KB");
assert.ok(size("assets/media/brand/luxureat-logo-64.webp") <= 2 * 1024 && size("assets/media/brand/luxureat-logo-96.webp") <= 3 * 1024, "navigation logos exceed their delivery budgets");
for (const service of ["selection", "partnership", "foodservice"]) {
  assert.ok(size(`assets/media/brand/home-service-${service}-420.webp`) <= 24 * 1024, `${service} service image exceeds 24 KB`);
}
for (const event of ["fhc-shanghai-2026", "cifie-changsha-2026-poster", "marca-china-2026-poster", "sial-guangzhou-2026"]) {
  assert.ok(size(`assets/media/events/${event}-520.webp`) <= 38 * 1024, `${event} delivery image exceeds 38 KB`);
  assert.ok(size(`assets/media/events/${event}-160.webp`) <= 7 * 1024, `${event} thumbnail exceeds 7 KB`);
}
for (const image of ["cover", "cold", "spoon", "care"]) {
  assert.ok(size(`assets/media/academy/caviar-after-opening-${image}.webp`) <= 110 * 1024, `${image} caviar article image exceeds 110 KB`);
}
assert.ok(size("assets/fonts/KingHwaOldSong-site.woff2") <= 1400 * 1024, "complete KingHwa site font exceeds 1.4 MB");
assert.ok(size("assets/fonts/LuxurEatZhiSong-site.woff2") <= 360 * 1024, "complete ZhiSong site font exceeds 360 KB");
assert.ok(size("assets/fonts/NyghtSerif-home-critical.woff2") <= 16 * 1024, "English home headline subset exceeds 16 KB");
assert.ok(size("assets/fonts/Spectral-home-critical.woff2") <= 32 * 1024, "English home body subset exceeds 32 KB");
assert.ok(size("assets/fonts/LuxurEatZhiSong-hero-critical.woff2") <= 64 * 1024, "Chinese home hero font exceeds 64 KB");
assert.ok(size("assets/fonts/KingHwaOldSong-hero-critical.woff2") <= 16 * 1024, "Chinese home hero headline font exceeds 16 KB");
assert.ok(size("assets/fonts/KingHwaOldSong-home-complete.woff2") <= 536 * 1024, "Chinese home headline font exceeds 536 KB including homepage and menu glyphs");
assert.ok(size("assets/fonts/LuxurEatZhiSong-home-complete.woff2") <= 164 * 1024, "Chinese home body font exceeds 164 KB including homepage and menu glyphs");
assert.ok(size("assets/fonts/KingHwaOldSong-market-hero-critical.woff2") <= 6 * 1024, "Chinese market hero headline font exceeds 6 KB");
assert.ok(size("assets/fonts/LuxurEatZhiSong-market-critical.woff2") <= 76 * 1024, "Chinese market first-view body font exceeds 76 KB");
assert.ok(size("assets/fonts/NyghtSerif-Regular-market.woff2") + size("assets/fonts/Spectral-Regular-market.woff2") <= 32 * 1024, "English market first-view fonts exceed 32 KB");
assert.ok(size("assets/media/market-services/china-market-hero-mobile.webp") <= 72 * 1024, "mobile China Market hero exceeds 72 KB");
const coreRuntime = read("assets/js/core.js").toString();
assert.ok(coreRuntime.includes('img[loading="lazy"]:not([data-lux-src])') && coreRuntime.includes('target.loading = "eager"') && coreRuntime.includes('luxIsMobile ? "600px 0px" : "1000px 0px"'), "native lazy images are not promoted near the viewport");
assert.match(coreRuntime, /\[data-lux-bg\], \[data-lux-home-bg\]/, "homepage photographic backgrounds are not deferred");
for (const locale of ["zh", "en"]) {
  const about = read(`${locale}/about-us.html`).toString();
  assert.ok((about.match(/class="lux-brand-promise-card"><img[^>]+loading="lazy"[^>]+fetchpriority="low"/g) || []).length === 4, `${locale} below-fold brand-promise images must load lazily`);
}
assert.ok(!fs.existsSync(path.join(root, "assets/fonts/KingHwaOldSong-subset.woff2")), "retired full KingHwa font remains bundled");
assert.ok(!fs.existsSync(path.join(root, "assets/fonts/LuxurEatZhiSongWeb-subset.woff2")), "retired full ZhiSong font remains bundled");
assert.ok(size("assets/media/brand/home-hero-truffle-mobile.m4v") <= 320 * 1024, "mobile hero video exceeds 320 KB");
assert.ok(size("assets/media/brand/about-hero-chi-siamo-mobile.m4v") <= 650 * 1024, "mobile about hero video exceeds 650 KB");
for (const file of [
  "about-china-operations-mobile.m4v", "about-consumer-needs-mobile.m4v",
  "cert-quality-system-mobile.m4v", "cert-capability-background-mobile.m4v",
  "contact-global-footprint-mobile.m4v",
]) assert.ok(size(`assets/media/brand/${file}`) <= 520 * 1024, `${file} exceeds 520 KB`);
assert.ok(size("assets/media/events/exhibition-atlas-globe-mobile.m4v") <= 180 * 1024, "mobile event atlas video exceeds 180 KB");
assert.ok(gzipSize("integration.css") <= 67 * 1024, "shared CSS exceeds the 67 KB compressed budget");
assert.ok(gzipSize("assets/js/core.js") <= 16 * 1024, "critical shared JavaScript including deferred media loading exceeds its 16 KB compressed budget");
assert.ok(gzipSize("assets/js/chat.js") <= 4 * 1024, "deferred chat interface exceeds 4 KB compressed");
assert.ok(gzipSize("assets/js/engagement.js") <= 17 * 1024, "optional newsletter, footer and legal JavaScript exceeds 17 KB compressed");
assert.ok(size("assets/data/academy-index.js") <= 70 * 1024, "academy listing index exceeds 70 KB");
assert.match(core, /rootMargin: luxIsMobile \? "600px 0px" : "1200px 0px"/, "mobile images start loading too late for scrolling");
assert.match(core, /readerObserver\.observe\(trigger\)/, "desktop reader data must wait until its cards approach the viewport");
assert.doesNotMatch(core, /setTimeout\(loadDeferredScripts/, "homepage reader data must not compete with media on a fixed timer");
assert.match(core, /const loadHomeEvents = \(\) => eventLoading \|\|=/, "homepage events still pull the product and journal data into the first view");
assert.doesNotMatch(core, /addEventListener\("scroll", loadDeferredScripts/, "scrolling starts the heavy product and journal scripts");
assert.match(core, /if \(luxIsMobile \|\| document.readyState === "complete"\) startHero\(\)/, "mobile hero video must start without waiting for full page load");
assert.match(core, /addEventListener\("load", startHero, \{ once: true \}\)/, "desktop hero video must wait for first-screen content without a fixed playback delay");
assert.match(read("assets/js/core.js").toString(), /data-lux-analytics-src/, "analytics cannot load after the mobile critical path");
assert.doesNotMatch(core, /https:\/\/embed\.tawk\.to\//, "third-party chat still loads from the critical shared runtime");
assert.doesNotMatch(core, /lux-tawk-placeholder|lux-chat-greeting/, "optional chat UI remains in the critical shared runtime");
assert.match(chat, /data-lux-chat-open/, "deferred chat interface has no local greeting actions");
assert.match(chat, /const load = \(\) =>[\s\S]*?https:\/\/embed\.tawk\.to\//, "Tawk does not wait for local chat intent");
assert.doesNotMatch(chat, /pointerover|focusin/, "hover or focus still connects to Tawk");
assert.match(chat, /luxureat_chat_greeting_shown/, "chat greeting is not limited to the first page of a browsing session");
assert.match(chat, /!shown && !matchMedia\("\(max-width: 767px\)"\)\.matches/, "mobile chat greeting can delay the largest contentful paint");
assert.match(chat, /document\.referrer[\s\S]*?navigationType === "navigate"/, "a new external or direct visit does not reset the chat greeting");
const sharedSeed = JSON.parse(read("scripts/templates/shared-content-manifest.json").toString());
assert.ok(sharedSeed.records.filter(item => item.role === "cookie-banner").every(item => /width="64" height="64"/.test(item.body) && item.body.includes("luxureat-logo-64.webp")), "audited native cookie blocks retain the delivery-sized logo");
assert.ok(core.includes("window.LUXUREAT_SHARED?.cookieHtml"), "cookie banner must use current WordPress content");
assert.match(read("assets/js/core.js").toString(), /luxIsMobile \? 15000 : 1000/, "mobile analytics still competes with first-screen content");
assert.equal(size("assets/fonts/MaterialSymbolsOutlined-subset.ttf") <= 12 * 1024, true, "material icon subset exceeds 12 KB");
assert.doesNotMatch(css, /src:\s*url\(["']?assets\/fonts\/(?!MaterialSymbols|KingHwaOldSong-site\.woff2\?v=search-font1|LuxurEatZhiSong-site\.woff2\?v=search-font1)/, "shared CSS contains an unapproved text-font URL");
assert.match(core, /new IntersectionObserver\(\(\[entry\]\) =>[\s\S]*?\.observe\(sentinel\)/, "back-to-top visibility still relies on scroll-time layout reads");
assert.match(core, /const activeScroller = \(\) => document\.querySelector\("\.lux-product-detail:not\(\[hidden\]\) \.lux-product-body, \.lux-reader:not\(\[hidden\]\) \.lux-reader-body, \.lux-footer-modal:not\(\[hidden\]\) \.lux-footer-modal-body\.is-legal"\)[\s\S]*?const scrollPosition = \(\) => activeScroller\(\)/, "back-to-top does not target the active page or modal scroller");
assert.match(core, /document\.addEventListener\("scroll", update, \{ capture: true, passive: true \}\)/, "back-to-top visibility does not track scrolling inside modal panes");
assert.match(core, /const headerSentinel = document\.createElement\("span"\)[\s\S]*?\.observe\(headerSentinel\)/, "header scroll state still relies on startup layout reads");
assert.doesNotMatch(core, /scrollRestoration|luxureatScroll:|setTimeout\(retry, 100\)/, "custom restoration can override early scrolling");

for (const lang of ["zh", "en"]) {
  const home = read(`${lang}/index.html`).toString();
  assert.match(home, /<style data-lux-home-critical>[\s\S]*?\.lux-home-hero/ , `${lang} home lacks inline first-view CSS`);
  for (const tag of home.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)) {
    assert.doesNotMatch(tag[0], /media="print"|onload=/, `${lang} home paints a temporary layout before its stylesheets apply`);
  }
  assert.doesNotMatch(home, /(?:preconnect|dns-prefetch)[^>]+embed\.tawk\.to/, "homepage still connects to chat before user intent");
  assert.match(home, /assets\/js\/chat\.js/, "homepage does not load the lightweight local chat greeting");
  assert.match(home, /rel="preload"[^>]+home-hero-truffle-poster-lite-v2\.webp/);
  for (const image of ["knowledge", "quality", "arrivals"]) assert.match(home, new RegExp(`wp-content/uploads/2026/11/lux-home-italian-${image}\\.webp`), `${lang} home lacks the optimized WordPress ${image} image`);
  assert.match(home, /assets\/js\/core\.js\?v=[^"']+-mobile-prefetch2/, `${lang} home still references cached image loading code`);
  assert.match(home, /lux-home-hero-mark[^>]+luxureat-logo-144\.webp/);
  assert.match(home, /data-lux-autoplay[^>]+class="lux-hero-video"[^>]+preload="none"/);
  assert.match(home, /data-lux-deferred-scripts/);
  const marketSlide = home.match(/<img[^>]+class="lux-market-slide is-active"[^>]*>/)?.[0] || "";
  assert.match(marketSlide, /data-lux-mobile-src=/, `${lang} deferred values image has no mobile candidate`);
  assert.match(marketSlide, /data-lux-src=/, `${lang} offscreen values image bypasses the viewport loader`);
  assert.doesNotMatch(marketSlide, /\s(?:src|srcset)=/, `${lang} values image starts a duplicate native request`);
  for (const background of ["home-selected-products-background", "home-partnership-parallax", "home-partnership-real-parallax"]) {
    assert.ok(home.includes(`data-lux-home-bg="../assets/media/brand/${background}.webp"`), `${lang} ${background} bypasses the viewport loader`);
  }
  for (const background of ["home-selected-curated-background", "home-values-background", "home-brand-journey-background", "home-partnership-process"]) {
    assert.match(home, new RegExp(`data-lux-home-bg="\\.\\.\\/assets\\/media\\/brand\\/${background}\\.webp"`), `${lang} homepage background is requested before its section`);
  }
  assert.match(home, /home-selected-truffle-960\.webp 960w" sizes="\(max-width: 767px\) 100vw, 33vw"/, "homepage truffle card requests a full-width image");
  assert.match(home, /home-selected-seasoning-oil-960\.webp 960w" sizes="\(max-width: 767px\) 100vw, 33vw"/, "homepage oil card requests a full-width image");
  assert.match(home, /rel="icon"[^>]+luxureat-logo\.png/);
  if (lang === "en") assert.match(home, /rel="preload"[^>]+NyghtSerif-home-critical\.woff2/);
  assert.match(home, lang === "zh" ? /rel="preload"[^>]+LuxurEatZhiSong-hero-critical\.woff2/ : /rel="preload"[^>]+Spectral-home-critical\.woff2/);
  if (lang === "zh") assert.match(home, /rel="preload"[^>]+KingHwaOldSong-hero-critical\.woff2/);
  if (lang === "zh") {
    assert.match(home, /KingHwaOldSong-home-complete\.woff2/);
    assert.match(home, /LuxurEatZhiSong-home-complete\.woff2/);
    assert.doesNotMatch(home, /(?:KingHwaOldSong|LuxurEatZhiSong)-site\.woff2/, "Chinese homepage downloads full site fonts");
  }
  if (lang === "zh") assert.doesNotMatch(home, /rel="preload"[^>]+(?:KingHwaOldSong-home-critical|LuxurEatZhiSong-home-subset)\.woff2/);
  if (lang === "zh") assert.doesNotMatch(home, /rel="preload"[^>]+(?:KingHwaOldSong-site|LuxurEatZhiSong-site)\.woff2/);
  assert.match(home, /class="lux-home-page /);
  assert.match(home, /<html class="[^"]*lux-home-root/);
  assert.match(home, /data-lux-critical-fonts/);
  assert.doesNotMatch(home, /href="cooperation\.html#private-label">(?:了解合作方案|Explore Partnership)<\/a>/, "removed partnership CTA returned");
  assert.match(home, /home-china-partnership-caviar-mobile\.webp\?v=[^ ]+ 640w,[^\"]+" sizes="\(max-width: 600px\) 76vw, \(max-width: 900px\) 590px, 34vw"/, "partnership image sizes no longer match its layout");
  assert.match(home, /home-china-partnership-truffles-mobile\.webp\?v=[^ ]+ 720w,[^\"]+" sizes="\(max-width: 600px\) 50vw, \(max-width: 900px\) 346px, 20vw"/, "partnership inset sizes no longer match its layout");
  assert.match(home, /font-display:swap/);
  assert.doesNotMatch(home, /font-display:block/);
  assert.doesNotMatch(home, /\.fade-in-up\s*\{[^}]*opacity:\s*0|@keyframes fadeInUp\s*\{[^}]*opacity:\s*0/, "home hero animation must not hide the LCP text");
  assert.doesNotMatch(home, /rel="preload"[^>]+MaterialSymbolsOutlined-subset\.ttf/);
  const footer = home.match(/<footer class="lux-footer">[\s\S]*?<\/footer>/)?.[0] || "";
  assert.doesNotMatch(footer, /loading="lazy"/, "footer still delays its small local graphics");
  assert.match(footer, /loading="eager" fetchpriority="low"/, "footer graphics do not load early at low priority");
  assert.doesNotMatch(home, /<script\b(?=[^>]*\bsrc=)(?![^>]*\b(?:defer|async)\b)/i);
}

const allHtml = ["zh", "en"].flatMap((lang) => fs.readdirSync(path.join(root, lang)).filter((name) => name.endsWith(".html")).map((name) => read(`${lang}/${name}`).toString())).join("\n");
assert.match(allHtml, /assets\/data\/image-variants\.js/);
assert.ok(size("assets/data/image-variants.js") <= 30 * 1024, "responsive image manifest exceeds 30 KB");
assert.doesNotMatch(allHtml, /assets\/fonts\/[^"']+\.(?:woff2|ttf)(?!\?v=)/, "a page still contains an unversioned font URL");
assert.doesNotMatch(allHtml, /srcset="([^" ]+-mobile\.webp) \d+w, \1 \d+w"/, "a responsive image repeats its mobile source as the desktop candidate");
for (const match of allHtml.matchAll(/<img\b[^>]*(?:\.avif|\.gif|\.jpe?g|\.png|\.webp)[^>]*>/gi)) {
  assert.match(match[0], /\bwidth="\d+"/i, "a raster image has no intrinsic width");
  assert.match(match[0], /\bheight="\d+"/i, "a raster image has no intrinsic height");
}
for (const lang of ["zh", "en"]) for (const name of fs.readdirSync(path.join(root, lang)).filter((file) => file.endsWith(".html"))) {
  const html = read(`${lang}/${name}`).toString();
  for (const match of html.matchAll(/<img\b[^>]*\ssrc=["']([^"']+)["'][^>]*>/gi)) {
    const source = match[1].split(/[?#]/, 1)[0];
    if (!/^\.\.\/assets\/media\/.*\.(?:avif|jpe?g|png|webp)$/i.test(source)) continue;
    const file = path.resolve(root, lang, source);
    const intrinsicWidth = Number(match[0].match(/\bwidth=["'](\d+)["']/i)?.[1]);
    if (!fs.existsSync(file) || intrinsicWidth <= 720 || size(path.relative(root, file)) <= 100 * 1024) continue;
    assert.match(match[0], /\bsrcset=/i, `${lang}/${name} has a large image without a mobile candidate: ${source}`);
  }
}
for (const runtime of ["academy", "events", "journal", "products"]) {
  assert.match(read(`assets/js/${runtime}.js`).toString(), /luxResponsiveData/, `${runtime} does not select responsive dynamic images`);
}
assert.match(read("zh/index.html").toString(), /data-lux-mobile-src="\.\.\/assets\/media\/brand\/home-service-selection-mobile\.webp\?v=[^"]+"/);
assert.match(read("zh/index.html").toString(), /srcset="\.\.\/assets\/media\/brand\/[^"']+-mobile\.webp\?v=[^ ]+ \d+w, \.\.\/assets\/media\/brand\/[^"']+ \d+w" sizes="100vw"/, "critical responsive images do not expose a native srcset");
for (const file of fs.readdirSync(path.join(root, "assets/media/brand")).filter((name) => name.endsWith("-mobile.webp"))) {
  assert.ok(size(`assets/media/brand/${file}`) <= 120 * 1024, `${file} exceeds the 120 KB mobile image budget`);
}

for (const slug of ["about-us", "product", "recipe", "brand", "blog", "certification", "cooperation", "china-market-insights", "import-export-services", "contact"]) {
  const page = read(`zh/${slug}.html`).toString();
  const headline = "assets/fonts/KingHwaOldSong-site.woff2";
  const body = "assets/fonts/LuxurEatZhiSong-site.woff2";
  assert.ok(size(headline) + size(body) <= 1760 * 1024, `${slug} complete Chinese site fonts exceed 1.76 MB`);
  assert.match(page, /rel="preload"[^>]+KingHwaOldSong-[^"']+(?:critical|subset)\.woff2/);
  assert.match(page, /rel="preload"[^>]+LuxurEatZhiSong-[^"']+(?:critical|subset)\.woff2/);
  assert.doesNotMatch(page, /rel="preload"[^>]+(?:KingHwaOldSong-site|LuxurEatZhiSong-site)\.woff2/);
}
for (const lang of ["zh", "en"]) {
  const market = read(`${lang}/china-market-insights.html`).toString();
  assert.match(market, /rel="preload"[^>]+china-market-hero-mobile\.webp[^>]+media="\(max-width: 640px\)"[^>]+fetchpriority="high"/);
  assert.doesNotMatch(market, /rel="preload"[^>]+MaterialSymbolsOutlined-subset\.ttf/);
  assert.match(market, /lux-newsletter-icon" loading="lazy"/);
}

const videoMarkup = ["en", "zh"].flatMap((lang) => fs.readdirSync(path.join(root, lang)).filter((name) => name.endsWith(".html")).map((name) => read(`${lang}/${name}`).toString())).join("\n") + read("assets/js/events.js").toString() + sharedSeed.records.filter(item => item.role === "event-atlas").map(item => item.body).join("\n");
for (const match of videoMarkup.matchAll(/<video\b[\s\S]*?<\/video>/g)) {
  assert.match(match[0], /muted/);
  assert.match(match[0], /playsinline/);
  if (match[0].includes("editorial-mosaic")) continue;
  assert.match(match[0], /webkit-playsinline/);
  assert.match(match[0], /poster=/);
  if (!match[0].includes("home-partnership-")) assert.match(match[0], /<source media="\(max-width: 640px\)"[^>]+-mobile\.m4v/);
  assert.doesNotMatch(match[0], /\bcontrols(?:=|\s|>)/);
}
const videoRuntime = read("assets/js/core.js").toString();
assert.match(videoRuntime, /video\.setAttribute\("autoplay", ""\)/, "viewport videos are not promoted to autoplay before playback");
assert.match(videoRuntime, /data-lux-play-blocked/, "blocked mobile autoplay is not retried after user interaction");
assert.doesNotMatch(videoRuntime, /luxVideoPreloadObserver|rootMargin: luxIsMobile \? "400px 0px" : "200px 0px"/, "offscreen video transfer still competes with images");
assert.match(css, /::-webkit-media-controls-enclosure/, "Safari's native video control enclosure is not hidden");

console.log("Performance budgets passed.");
