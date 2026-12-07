const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};
const load = (file, key) => {
  const context = {
    window: {},
    URL,
    location: { href: "https://example.test/" },
    document: { currentScript: { src: `https://example.test/${file}` } },
  };
  vm.runInNewContext(read(file), context, { filename: file });
  return context.window[key];
};
const localMedia = (value) => String(value || "")
  .replace(/^https:\/\/example\.test\//, "")
  .replace(/^\.\.\//, "");

for (const file of [
  "assets/data/products.js",
  "assets/data/events.js",
  "assets/data/brand-news.js",
  "assets/data/journal.js",
  "assets/data/academy-index.js",
  "assets/data/brand.js",
  "assets/js/core.js",
  "assets/js/engagement.js",
  "assets/js/products.js",
  "assets/js/events.js",
  "assets/js/journal.js",
  "assets/js/brand.js",
]) assert(fs.existsSync(path.join(root, file)), `missing ${file}`);

const products = load("assets/data/products.js", "LUXUREAT_PRODUCT_DATA");
const events = load("assets/data/events.js", "LUXUREAT_EVENT_DATA");
const brandNews = load("assets/data/brand-news.js", "LUXUREAT_BRAND_NEWS");
const journal = load("assets/data/journal.js", "LUXUREAT_ARTICLE_DATA");
const recipeProductCategories = new Set(["caviar", "truffle", "olive-oil", "pizza", "gelato"]);
const recipeLinkedProductCategories = new Set([...recipeProductCategories, "pasta"]);
const pastaProducts = Object.entries(products.products).filter(([key, product]) => key.startsWith("zh-") && product.category === "pasta");
for (const lang of ["zh", "en"]) {
  const elixirs = Object.entries(products.products).filter(([key, product]) => key.startsWith(`${lang}-`) && product.series === "TrufflElixir");
  assert(elixirs.length === 6, `${lang} TrufflElixir catalogue must contain the six supplied flavours`);
  assert(elixirs.every(([, product]) => product.unit === "100 ml" && product.typeKey === "syrup" && product.sku.startsWith("TE-ELX-100-") && product.details.some(({ label, value }) => label === "EAN-13" && /^\d{13}$/.test(value))), `${lang} TrufflElixir label identity is incomplete`);
  assert(elixirs.every(([, product]) => !product.registration && !product.showcaseVideoIds?.length && !/gluten-free|无麸质/i.test(product.desc)), `${lang} TrufflElixir must not inherit unrelated videos or unverified claims`);
  for (const [, product] of elixirs) {
    const tamarind = product.id.includes("tamarind");
    const mediaItems = [...product.showcaseMedia, ...product.storyMedia];
    assert(mediaItems.length === (tamarind ? 6 : 5) && mediaItems.filter(({ type }) => type === "video").length === (tamarind ? 2 : 5), `${product.id} media must match its supplied folder`);
    assert(new Set(mediaItems.map(({ src }) => src)).size === mediaItems.length && product.storyMedia.length === 2 && product.storyMedia.every(({ type }) => type === "video"), `${product.id} must keep two videos below its description without duplicating the upper media`);
    for (const media of mediaItems) {
      assert(media.ratio > 0 && [media.src, media.poster].filter(Boolean).every((url) => fs.existsSync(path.join(root, "assets", url.split("/assets/")[1]))), `${product.id} media file or aspect ratio is missing`);
    }
  }
}
assert(pastaProducts.length === 23, "bilingual pasta catalogue does not contain all 23 supplied products");
assert(pastaProducts.every(([, product]) => product.typeKey === "pasta" && product.eyebrow === "面食" && product.gallery.length === 4), "pasta category, label type or four-image gallery is incomplete");
assert(pastaProducts.every(([, product]) => product.gallery[0] === product.image && product.gallery.slice(1).every((image) => image.includes("/products/pasta/process-"))), "pasta gallery does not preserve each lead image before the three supplied process images");
assert(Object.keys(products.products).filter((key) => key.startsWith("en-") && products.products[key].category === "pasta").length === 23, "English pasta catalogue does not contain all 23 supplied products");
for (const locale of ["zh", "en"]) {
  const productPage = read(`${locale}/product.html`);
  assert(productPage.indexOf('data-caviar-filter="pasta"') < productPage.indexOf('data-caviar-filter="gelato"'), `${locale} Pasta category is not listed before Italian Gelato`);
  assert(!productPage.includes('data-caviar-filter-group="type"'), `${locale} obsolete label-type filters remain`);
}
assert(read("zh/product.html").includes('"KingHwa Labels Critical"'), "mixed Chinese product titles do not keep KingHwa for Latin characters and numerals");
for (const article of Object.values(journal.articles).filter((item) => item.type === "recipe")) {
  assert(recipeProductCategories.has(article.productCategory), `${article.title} does not link to a matching product category`);
  assert(article.productCategories?.length && article.productCategories.every((category) => recipeLinkedProductCategories.has(category)), `${article.title} has incomplete related-product categories`);
}
for (const slug of ["truffle-tagliolini", "truffle-ravioli", "olive-pasta", "family-spaghetti-pomodoro"]) {
  const categories = journal.articles[`zh-recipe-${slug}`].productCategories;
  assert(categories.includes("pasta") && categories.length === 2, `${slug} does not link to both pasta and its paired product category`);
}
for (const slug of ["truffle-summer-crostini", "truffle-trout", "truffle-lamb"]) {
  const categories = journal.articles[`zh-recipe-${slug}`].productCategories;
  assert(categories.includes("truffle") && categories.includes("olive-oil"), `${slug} does not link to both truffle and olive-oil products`);
}

const media = [
  ...Object.values(products.images || {}),
  ...Object.values(products.galleries || {}).flat(),
  ...(events.events || []).flatMap((event) => [event.image, event.poster]),
  ...Object.values(journal.images || {}),
];
for (const value of new Set(media)) {
  const file = localMedia(value);
  assert(file.startsWith("assets/media/"), `legacy media path: ${value}`);
  assert(fs.existsSync(path.join(root, file)), `missing media: ${file}`);
}

const sourceFiles = [
  ...fs.readdirSync(path.join(root, "zh")).filter((name) => name.endsWith(".html")).map((name) => `zh/${name}`),
  ...fs.readdirSync(path.join(root, "en")).filter((name) => name.endsWith(".html")).map((name) => `en/${name}`),
];
const html = sourceFiles.map(read).join("\n");

// A missing glyph makes the browser fall back per character and visibly mixes
// Chinese families. Cover every Chinese character used by static and dynamic
// content in both site fonts, rather than trying to predict where it renders.
const cjk = /[\u3000-\u303f\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]/g;
const chineseSources = [
  ...sourceFiles,
  ...["assets/data", "assets/js"].flatMap((directory) => fs.readdirSync(path.join(root, directory))
    .filter((name) => name.endsWith(".js")).map((name) => `${directory}/${name}`)),
  "site.config.mjs",
];
const requiredChineseGlyphs = new Set(chineseSources.flatMap((file) => read(file).match(cjk) || []));
const siteGlyphManifest = new Set(read("assets/fonts/KingHwaOldSong-site-glyphs.txt").match(cjk) || []);
const missingSiteGlyphs = [...requiredChineseGlyphs].filter((glyph) => !siteGlyphManifest.has(glyph));
assert(!missingSiteGlyphs.length, `Chinese site fonts are missing: ${missingSiteGlyphs.join("")}`);

const typographyCss = ["integration.css", ...fs.readdirSync(path.join(root, "assets/css"))
  .filter((name) => name.endsWith(".css") && !name.startsWith("tailwind-"))
  .map((name) => `assets/css/${name}`)].map(read).join("\n");
const allowedFontFamilies = new Set([
  "inherit", '"Material Symbols Outlined"', '"Nyght Serif"', '"Spectral"', '"Lux Catalogue Latin"', '"Lux Catalogue Latin", serif',
  '"KingHwa Old Song Site"', '"LuxurEat ZhiSong Site"', '"LuxChinaMedia"', '"KingHwa Search"', '"ZhiSong Search"',
  '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif',
]);
const unapprovedFontFamilies = [...typographyCss.matchAll(/font-family\s*:\s*([^;}]+)/g)]
  .map((match) => match[1].replace(/\s*!important\s*$/, "").trim())
  .filter((family) => !family.startsWith("var(") && !allowedFontFamilies.has(family));
assert(!unapprovedFontFamilies.length, `unapproved text font declaration(s): ${[...new Set(unapprovedFontFamilies)].join(", ")}`);
const marketServicesCss = read("assets/css/market-services.css");
const zhNewsPage = read("zh/brand.html");
const zhMarketPage = read("zh/china-market-insights.html");
const zhServicesPage = read("zh/import-export-services.html");
assert(!marketServicesCss.includes('--lux-zh-headline:')
  && [zhNewsPage, zhMarketPage, zhServicesPage].every((page) => !page.includes('@font-face{font-family:"Nyght Serif"') && !page.includes('--lux-zh-body:"Nyght Serif",'))
  && zhMarketPage.includes('--lux-page-heading:"KingHwa Market Hero Critical","KingHwa Market Critical"!important')
  && zhServicesPage.includes('--lux-zh-body:"ZhiSong Page Critical","LuxurEat ZhiSong Site"!important'), "Chinese news, market and service pages do not keep their page-specific KingHwa/ZhiSong families free of Nyght mixing");
assert(marketServicesCss.includes('--lux-en-display: "Nyght Serif";') && marketServicesCss.includes('--lux-en-body: "Spectral";'), "English market and service pages do not keep the Nyght/Spectral pairing");
assert(!/Georgia|Times New Roman|Arial|sans-serif/.test(marketServicesCss), "China pages contain an unapproved fallback font");
assert(!marketServicesCss.includes('[style*="margin-top:clamp"]'), "market-services.css still depends on inline-style string matching");
assert(marketServicesCss.includes('market-shanghai-night.webp\") center 46% / cover fixed no-repeat') && marketServicesCss.includes('background-image: url(\"../media/market-services/market-shanghai-night-mobile.webp\")') && marketServicesCss.includes('background-attachment: scroll') && marketServicesCss.includes('background-size: 100% auto') && !zhMarketPage.includes('market-shanghai-night.webp'), "Shanghai skyline is not fixed on desktop and reliably positioned on mobile");
for (const cityAsset of ["shanghai", "beijing", "guangzhou", "shenzhen", "chengdu-chongqing"]) {
  assert(fs.existsSync(path.join(root, `assets/media/market-cities/${cityAsset}.svg`)), `missing city SVG: ${cityAsset}`);
  assert(marketServicesCss.includes(`../media/market-cities/${cityAsset}.svg`), `city SVG is not used: ${cityAsset}`);
}
assert(marketServicesCss.includes('chengdu-chongqing.svg?v=20260902-2'), "Chengdu-Chongqing SVG is not cache-busted");
for (const locale of ["zh", "en"]) {
  const home = read(`${locale}/index.html`);
  for (const href of ["china-market-insights.html", "import-export-services.html", "cooperation.html"]) {
    assert(home.includes(`class="lux-home-process-card-link" href="${href}"`), `${locale} homepage process card does not link to ${href}`);
  }
  const market = read(`${locale}/china-market-insights.html`);
  assert(market.includes(locale === "zh" ? "中意贸易已有坚实基础" : "established Italy–China trade base"), `${locale} market explanations do not include a data-led trade conclusion`);
  assert(market.includes('class="lux-market-section-bridge"'), `${locale} market page is missing the trade-to-wine image bridge`);
  const services = read(`${locale}/import-export-services.html`);
  assert(services.includes('class="lux-service-section-bridge"'), `${locale} service page is missing the why-to-brand image bridge`);
}
const importExportRuntime = read("assets/js/import-export.js");
assert(importExportRuntime.includes('classList.add("is-auto-flipped")') && importExportRuntime.includes("faqVisual.offsetHeight - faqVisual.parentElement.clientHeight"), "service-page viewport flips or full FAQ image travel are missing");
assert(importExportRuntime.includes('link.classList.contains("is-tapped")') && importExportRuntime.includes('card.classList.toggle("is-tapped")'), "service-page hover interactions do not have touch equivalents");
assert(importExportRuntime.includes('window.open(pdfUrl, "_blank", "noopener")') && importExportRuntime.includes('classList.toggle("is-prompt-visible", entry.isIntersecting)'), "catalogue readers do not expose mobile full-PDF browsing and viewport prompts");
const catalogueCss = read("assets/css/import-export-catalogues.css");
assert(catalogueCss.includes('content: "单击即可在线浏览"') && catalogueCss.includes("transition: opacity .55s ease") && catalogueCss.includes(".lux-catalogue-reader:hover"), "catalogue reader hover and mobile prompt overlay are missing");
assert(marketServicesCss.includes("#business-development .lux-ms-card {\n  padding: 0 24px 30px;") && marketServicesCss.includes("background: #111514;\n}\n.lux-why-image-strip"), "service-page borderless business cards or dark image separators are missing");
assert(marketServicesCss.includes("background: linear-gradient(#e9e6df 0 50%, #ebe7df 50%)") && marketServicesCss.includes("background: linear-gradient(#111514 0 50%, #ebe7df 50%)") && marketServicesCss.includes("background-color: #111514") && marketServicesCss.includes("background-blend-mode: normal"), "section image bridges do not inherit adjoining backgrounds or dark city SVG treatment is missing");
assert(marketServicesCss.includes(".lux-faq-tools {\n    position: sticky;\n    top: 72px;") && marketServicesCss.includes("#italian-wine .lux-ms-heading .lux-ms-lead { color: #292621; }"), "mobile FAQ tools are not sticky or wine copy lacks light-background contrast");
const marketInsightsRuntime = read("assets/js/market-insights.js");
assert(marketInsightsRuntime.includes('document.querySelectorAll("[data-market-copy-group]")') && marketServicesCss.includes("content: attr(data-market-card-explanation)"), "market-card explanatory copy transitions are missing");
assert(marketServicesCss.includes("grid-template-rows: auto auto") && marketServicesCss.includes(".lux-service-group > a small {\n  position: absolute;"), "service bento cards do not keep a fixed hover footprint");

assert(!html.includes("assets/images/"), "HTML still references assets/images");
assert(!html.includes("assets/article-images/"), "HTML still references assets/article-images");
assert(!html.includes("latest-event.js"), "HTML still loads the obsolete latest-event.js");
assert(!fs.existsSync(path.join(root, "main.js")), "legacy main.js still exists");
assert(!fs.existsSync(path.join(root, "latest-event.js")), "legacy latest-event.js still exists");

const event = events.events.find((item) => item.id === "marca-china-2026");
assert(event?.image?.endsWith("/marca-china-2026.png"), "latest event does not use supplied PNG");
assert(event?.poster?.endsWith("/marca-china-2026-poster.webp"), "latest event homepage poster is missing");

const productRuntime = read("assets/js/products.js");
assert(productRuntime.includes("const activeFilters = { category: new Set(), type: new Set() }"), "product filters do not expose category and label-type multi-select state");
assert(productRuntime.includes('item.dataset.species.split(" ").some((category) => activeFilters.category.has(category))') && productRuntime.includes("activeFilters.type.has(item.dataset.productType)"), "product cards do not combine multi-category and label-type filters");
assert(productRuntime.includes('new URLSearchParams(location.search).getAll("category")') && productRuntime.includes("requestedCategory?.click()") && productRuntime.includes('button.dataset.caviarFilter === category'), "product links do not initialize the matching catalogue filter");
assert(productRuntime.includes("暂无可浏览的相关产品") && productRuntime.includes("No matching products are listed") && productRuntime.includes("咨询产品供应") && productRuntime.includes("Ask about availability") && productRuntime.includes("empty.hidden = visibleCount !== 0"), "bilingual product empty-search inquiry is missing");
assert(productRuntime.includes("shouldCenterEmpty") && productRuntime.includes('empty.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" })'), "empty product state does not center itself when first shown");
assert(productRuntime.includes("data-product-image-zoom") && productRuntime.includes("imageLightbox.showModal()"), "product detail image lightbox is missing");
assert((productRuntime.match(/openImageLightbox\(/g) || []).length === 1 && productRuntime.includes('classList.toggle("is-secondary", galleryButton.dataset.productGallery !== "0")'), "product thumbnails must only switch images while the main image alone opens the lightbox");
const productPresentation = JSON.parse(read("scripts/templates/product-presentation-manifest.json"));
assert(productRuntime.includes("const content = product.relatedContent") && !productRuntime.includes("const pastaContent = related("), "product reader must use WordPress relationship fields instead of theme content rules");
for (const [id] of Object.entries(products.products).filter(([, product]) => product.categories?.includes("pasta"))) {
  const row = productPresentation.find(row => row.id === id);
  assert(row?.data.relatedContent, `pasta relationships are missing: ${id}`);
  const expectedSlugs = id.endsWith('-truffle-fettuccine') ? ["truffle-tagliolini", "truffle-truffle-aroma-pairing", "pasta-academy"] : ["olive-pasta", "pasta-academy", "dictionary-pasta-risotto", "cooking-techniques"];
  for (const slug of expectedSlugs) {
    assert(row.data.relatedContent.links.some(([, href]) => href.endsWith(`-${slug}`)), `pasta CTA target is missing: ${id}/${slug}`);
  }
}
for (const locale of ["zh", "en"]) {
  assert(read(`${locale}/about-us.html`).includes("lux-brand-promise-link"), `${locale} brand-promise verification link is not using the deep-green treatment`);
}
assert(read("integration.css").includes(".lux-brand-promise-link") && read("integration.css").includes("color: #145a4a"), "brand-promise verification link is not deep green");
assert(read("integration.css").includes("color: #806018") && read("integration.css").includes("border-color: #806018"), "brand-promise verification link hover is not deep gold");
for (const selector of [".lux-recipe-product-link", ".lux-breadcrumb a"]) {
  assert(read("integration.css").includes(selector), `deep-green internal link interaction is incomplete: ${selector}`);
}

const journalRuntime = read("assets/js/journal.js");
assert(journalRuntime.includes('luxJournalAsset("vendor/leaflet/leaflet.js")'), "self-hosted Leaflet map runtime is missing");
assert(!journalRuntime.includes("unpkg.com/leaflet"), "Leaflet still depends on a third-party script CDN");
assert(journalRuntime.includes("tile.openstreetmap.org/{z}/{x}/{y}.png"), "OSM China basemap is missing");
assert(journalRuntime.includes("data-map-reset"), "OSM China reset control is missing");
assert(journalRuntime.includes('marker.on("mouseover"'), "map marker hover previews are missing");
assert(!/https:\/\/webapi\.amap\.com\//.test(journalRuntime), "legacy AMap loader is still present");
assert(brandNews.length === 17 && brandNews.every((item) => item.zh && item.en), "bilingual News Centre articles are incomplete");
const newFhcNews = brandNews.find((item) => item.id === "fhc-shanghai-2026-new-products");
assert(newFhcNews?.eventId === "fhc-shanghai-2026" && newFhcNews.cardImage.endsWith("fhc-shanghai-2026-booth.webp") && newFhcNews.zh.sections.length === 4 && newFhcNews.en.sections.length === 4, "new FHC bilingual news is incomplete or uses the wrong image");
const fhcNews = brandNews.filter((item) => item.eventId === "fhc-shanghai-2026" && item.id !== newFhcNews.id);
assert(fhcNews.length === 2 && fhcNews.every((item) => item.relatedNewsId && item.zh.sourceUrl === "https://www.fhcchina.com/" && item.zh.sections.some((section) => section[2]?.length) && item.en.sections.some((section) => section[2]?.length)), "FHC bilingual news, images or links are incomplete");
assert(new Set(fhcNews.flatMap((item) => [item.cardImage, ...item.zh.sections.flatMap((section) => (section[2] || []).map((media) => media.src))])).size === 4, "FHC breakfast images must not repeat");
assert(fhcNews.find((item) => item.id === "fhc-shanghai-2026-pancakes")?.cardImage.endsWith("fhc-breakfast-pairings-2026.webp"), "FHC pancake cover does not use the requested image");
assert(fhcNews.find((item) => item.id === "fhc-shanghai-2026-breakfast")?.cardImage.endsWith("fhc-2026-food-industry.webp") && fhcNews.every((item) => !item.imageNote), "FHC cover or removed image note is incorrect");
assert(fhcNews.find((item) => item.id === "fhc-shanghai-2026-breakfast")?.zh.sections[2][2][0].sourceUrl === "https://www.shifair.com/", "FHC chef image must credit Shifair");
const parisNews = brandNews.find((item) => item.id === "sial-paris-2026-preview");
assert(parisNews?.eventId === "sial-paris-2026" && parisNews.zh.sections.length === 5 && parisNews.en.sections.length === 5, "SIAL Paris bilingual news is not linked to its event");
assert(parisNews.zh.sections.flatMap((section) => section[2] || []).length === 3 && parisNews.en.sections.flatMap((section) => section[2] || []).length === 3, "SIAL Paris news images are not placed in the article");
assert(read("integration.css").includes("body.lux-academy-page .lux-pagination { color: #111; }") && read("integration.css").includes("body.lux-academy-page .lux-pagination button[aria-current=\"page\"] { border-color: #005b55; color: #005b55; }"), "Blog pagination colors are incorrect");
const romaNews = brandNews.find((item) => item.id === "roma-bar-show-2026");
assert(romaNews?.video.includes("roma-bar-show-2026.mp4") && romaNews.cardImage.endsWith("roma-bar-show-2026-cover.webp"), "Roma Bar Show article does not use the supplied video and cover");
assert(romaNews?.videoPoster.endsWith("roma-bar-show-2026-video-poster.jpg") && romaNews.videoWidth === 1080 && romaNews.videoHeight === 1920, "Roma Bar Show video poster or native dimensions are incomplete");
const changshaEvent = events.events.find((item) => item.id === "cifie-changsha-2026");
assert(changshaEvent?.video.includes("cifie-changsha-2026-video.mp4") && changshaEvent.videoSource?.en.includes("WeChat Channels"), "Changsha event video or source is incomplete");
assert(brandNews.filter((item) => item.eventId).length === 11 && journalRuntime.includes("lux-brand-news-event-link") && journalRuntime.includes("lux-brand-news-links"), "Brand News and Exhibitions & Events are not cross-linked");
assert(brandNews.filter((item) => item.eventId).every((item) => events.events.some((event) => event.id === item.eventId)), "a Brand News event link has no matching shared event record");
assert(journalRuntime.includes('data-news-open="${escapeHtml(item.id)}"') && journalRuntime.includes("renderBrandNews"), "News Centre previews do not open separate articles");
assert(!journalRuntime.includes("data-news-search-form") && !journalRuntime.includes("data-news-search-text"), "removed Brand News search UI is still present");
assert(journalRuntime.includes("preserveStack") && journalRuntime.includes('previous?.startsWith("event:")') && journalRuntime.includes('previous?.startsWith("news:")'), "Brand News and event links do not preserve modal back navigation");
assert(journalRuntime.includes("archiveOrigin") && journalRuntime.includes("render(archived.dataset.readerArchiveItem, false)"), "archive close/back navigation state is missing");
assert(journalRuntime.includes("data-reader-image") && journalRuntime.includes("imageLightbox.showModal()"), "article inline-image lightbox is missing");
assert(journalRuntime.includes('"品牌调查"'), "Chinese journal label is not localized");
assert(journalRuntime.includes('["品牌与产业", ["zh-harvest", "zh-truffle", "zh-service"]]'), "seasonal archive categories are not reorganized");
for (const id of ["ice-server", "breath", "hand-warm", "palate"]) {
  assert(!journal.articles[`zh-${id}`] && !journal.articles[`en-${id}`], `deleted seasonal article remains: ${id}`);
}
assert(journal.articles["zh-champagne"]?.title === "鱼子酱感官分析", "Chinese sensory-analysis article is missing");
assert(journal.articles["en-champagne"]?.title === "Sensory Analysis of Caviar", "English sensory-analysis article is missing");
assert(journal.articles["zh-mother-of-pearl"]?.title === "鱼子酱标签：品质与透明度", "Chinese labeling article is missing");
assert(journal.articles["en-mother-of-pearl"]?.title === "Caviar Labeling: Quality and Transparency", "English labeling article is missing");
assert(journal.articles["en-champagne"].sections.length === 11, "sensory-analysis DOCX content is incomplete");
assert(journal.articles["en-mother-of-pearl"].sectionMedia[0][0].src.includes("caviar-labeling-diagram"), "labeling diagram is missing");
for (const locale of ["zh", "en"]) {
  const news = read(`${locale}/brand.html`);
  assert(news.includes("data-exhibition-map"), `${locale} exhibition map mount is missing`);
  assert(news.includes("data-news-center"), `${locale} News Centre mount is missing`);
}
assert(read("zh/brand.html").includes("共同探索高端食品领域的创新方向与增长空间"), "Chinese Brand News hero copy is outdated");
assert(journalRuntime.includes("发布 LuxurEat（露意膳）参与的国际食品展会") && !journalRuntime.includes('latest: "最新活动"'), "Chinese exhibition heading copy is outdated");
assert(journalRuntime.includes("聚焦 LuxurEat（露意膳）的品牌动态、新品发布") && !journalRuntime.includes("Maison Journal"), "Chinese News Centre heading copy is outdated");
assert(journalRuntime.includes("<strong>${escapeHtml(story.title)}</strong>"), "News Centre preview title is missing");
assert(read("zh/about-us.html").includes("阅读详情") && !read("zh/about-us.html").includes("阅读详细叙事"), "Chinese featured journal link is outdated");
assert(read("en/about-us.html").includes("LuxurEat (露意膳) is a Chinese company established."), "English company description punctuation is outdated");
const accountRuntime = read("assets/js/core.js");
const engagementRuntime = read("assets/js/engagement.js");
const sharedSeed = JSON.parse(read("scripts/templates/shared-content-manifest.json"));
assert(accountRuntime.includes('luxureat_cookie_consent') && accountRuntime.includes('[data-cookie-choice]') && accountRuntime.includes('window.LUXUREAT_SHARED?.cookieHtml'), "native cookie content and consent handler are missing");
assert(accountRuntime.includes('luxGetCookieConsent() !== "analytics"') && ["zh", "en"].every(lang => sharedSeed.records.some(item => item.lang === lang && item.role === "cookie-banner" && ['data-cookie-choice="necessary"', 'data-cookie-choice="analytics"', 'data-footer-modal="cookie"'].every(control => item.body.includes(control)))), "analytics consent gate or audited native consent controls are incomplete");
assert(["zh", "en"].every(lang => ["privacy", "cookie", "terms", "shipping"].every(role => sharedSeed.records.some(item => item.lang === lang && item.role === role && item.body.includes("<h2")))), "audited bilingual policy migration inputs are incomplete");
assert(engagementRuntime.includes("window.LUXUREAT_SHARED?.endpoint") && engagementRuntime.includes('cache: "no-store"') && !engagementRuntime.includes("const privacyZh"), "footer content must read current WordPress blocks without historical policy fallback");
assert(engagementRuntime.includes('panel.classList.toggle("is-legal", isLegal)'), "legal footer dialogs do not expose their positioning state");
assert(!engagementRuntime.includes("data-account-form") && !engagementRuntime.includes("data-account-password"), "consumer account form UI remains in the optional runtime");
assert(!accountRuntime.includes("luxProtectMaterialIcons"), "static Material Symbols still use a document-wide mutation observer");
const integrationStyles = read("integration.css");
assert(integrationStyles.includes("width: 95vw !important;") && integrationStyles.includes("height: 95dvh !important;") && integrationStyles.includes("width: 100vw !important;") && integrationStyles.includes("height: 100dvh !important;"), "article dialogs do not use one enforced desktop size and full-screen mobile sizing");
assert(integrationStyles.includes("height: 45dvh;") && integrationStyles.includes("object-fit: contain;") && integrationStyles.includes("width: 75%;"), "Brand News hero or article-sheet proportions are incomplete");
assert(integrationStyles.includes(".lux-home-process-card-link::after") && integrationStyles.includes('content: "查看详情"') && integrationStyles.includes('content: "View Details"'), "homepage process cards are missing their visible bilingual detail affordance");
assert(/\.lux-footer-modal-panel\.is-legal \.lux-footer-modal-close\s*\{[^}]*top:\s*12px;[^}]*right:\s*14px;[^}]*border-color:\s*#101010;[^}]*border-width:\s*\.5px;/s.test(integrationStyles), "legal dialog close position or border does not match the blog reader close control");
assert(/\.lux-reader-close:active,[\s\S]*?\.lux-footer-modal-panel\.is-legal \.lux-footer-modal-close:hover,[\s\S]*?background:\s*#9df5ec;[\s\S]*?box-shadow:\s*inset 0 0 0 1px #101010;[\s\S]*?transform:\s*none;/s.test(integrationStyles), "legal dialog close interaction does not reuse the blog reader close interaction");
assert(/\.lux-footer-modal-panel\.is-legal \.lux-footer-modal-body\s*\{[^}]*margin-top:\s*0;[^}]*padding-top:\s*72px;/s.test(integrationStyles), "legal dialog scroll viewport does not start at the panel top like the blog reader");
assert(/\.lux-footer-modal-panel\.is-legal::before\s*\{[^}]*height:\s*62px;[^}]*background:\s*rgba\(238, 234, 229, \.82\);[^}]*backdrop-filter:\s*blur\(12px\);/s.test(integrationStyles), "legal dialog mask does not match the panel tone or blur scrolling text beneath its close bar");
assert(/\.lux-product-thumb\s*\{[^}]*background:\s*#fff;/s.test(integrationStyles) && /\.lux-product-image\s*\{[^}]*background:\s*#fff;/s.test(integrationStyles), "product detail image containers are not white");
assert(/\.lux-product-thumb img\s*\{[^}]*object-fit:\s*contain;[^}]*object-position:\s*center;/s.test(integrationStyles) && /\.lux-product-image img\s*\{[^}]*object-fit:\s*contain;[^}]*object-position:\s*center;/s.test(integrationStyles), "product detail images are not centered without cropping");
assert(/\.lux-product-thumb:not\(:first-child\) img,[\s\S]*?\.lux-product-image\.is-secondary img\s*\{[^}]*object-fit:\s*cover;/s.test(integrationStyles), "secondary product gallery images do not fill their containers");
assert(/\.lux-product-recent-media\s*\{[^}]*background:\s*#fff;/s.test(integrationStyles) && /\.lux-product-recent-media > img\s*\{[^}]*object-fit:\s*contain;[^}]*object-position:\s*center;/s.test(integrationStyles), "recommended product thumbnails are not fully contained on white");
assert(/\.lux-product-recent-media:hover > img,[\s\S]*?transform:\s*scale\(1\.025\);/s.test(integrationStyles), "recommended product thumbnails do not provide the subtle hover zoom");
assert(!productRuntime.includes('"TEST"') && read("assets/data/products.js").includes('priceLabel: "PRICE"'), "product catalogue labels are not uniformly PRICE");
assert(/\.lux-product-catalog \[data-caviar-item\] > div:first-child > :is\(div, img\):first-child\s*\{[^}]*background-repeat:\s*no-repeat\s*!important;[^}]*background-size:\s*contain\s*!important;/s.test(integrationStyles), "product catalogue images are still cropped");
const newsletterStyles = read("assets/css/newsletter.css");
const coreScript = read("assets/js/core.js");
assert(integrationStyles.includes(".lux-header.is-scrolled") && integrationStyles.includes(".lux-header:has(.lux-nav.open)") && integrationStyles.includes("mix-blend-mode: difference"), "shared header contrast or mobile-menu surface styling is incomplete");
assert(integrationStyles.includes(".lux-reader-close:hover") && integrationStyles.includes("border-color: #101010;") && integrationStyles.includes("box-shadow: none;"), "article-reader close hover does not retain the default thin border");
assert(read("zh/about-us.html").includes("我们不使用的成分") && read("en/about-us.html").includes("Ingredients we do not use") && read("assets/css/journal.css").includes("lux-ingredient-standard-note"), "bilingual ingredient-exclusion statement is missing");
assert(read("assets/css/journal.css").includes("width:100vw") && !read("assets/css/journal.css").includes("border-left"), "brand-promise note is not full-width or still has a left accent rule");
assert(read("assets/js/certification-ui.js").includes("IntersectionObserver") && read("assets/css/certification.css").includes("is-scroll-flipped"), "certification glossary does not replay its scroll-triggered flip");
assert(integrationStyles.includes(".lux-header { position: fixed; grid-template-columns: auto 1fr; }") && !integrationStyles.includes(".lux-header { position: sticky; grid-template-columns: auto 1fr; }"), "mobile header is not fixed over the hero at the top");
assert(integrationStyles.includes(".lux-back-to-top:hover,.lux-back-to-top:focus-visible") && integrationStyles.includes("background:#9a6d22") && integrationStyles.includes("font: 700 13px/1.4"), "gold back-to-top hover or enlarged partnership detail link is missing");
assert(read("assets/css/rituals.css").includes("border-color:#81d8d0;color:#81d8d0"), "recipe-library detail CTA does not turn Tiffany blue");
assert(integrationStyles.includes('--lux-en-display: "Nyght Serif"') && integrationStyles.includes('--lux-en-heading: "Nyght Serif"') && read("en/contact.html").includes('NyghtSerif-Regular.woff2') && read("en/contact.html").includes('NyghtSerif-RegularItalic.woff2') && read("en/contact.html").includes('NyghtSerif-Bold.woff2'), "English headings do not use versioned Nyght Serif faces");
assert(integrationStyles.includes('--lux-en-body: "Spectral"') && read("en/contact.html").includes('Spectral-Regular.woff2') && read("en/contact.html").includes('Spectral-Italic.woff2') && read("en/contact.html").includes('Spectral-SemiBold.woff2'), "English body copy does not use versioned Spectral faces");
assert(integrationStyles.includes('html[lang^="en"] body *:not(.material-symbols-outlined)::before') && integrationStyles.includes('html[lang^="en"] body *:not(.material-symbols-outlined)::after') && integrationStyles.includes('font-family: var(--lux-en-heading) !important'), "English typography does not reject legacy text or generated-content fonts globally");
assert(integrationStyles.includes(".lux-cert-glossary-grid") && integrationStyles.includes("grid-template-columns: repeat(3, minmax(0, 1fr)) !important") && integrationStyles.includes(".lux-cert-principle"), "mobile certification cards are not arranged in three columns");
assert(integrationStyles.includes("grid-template-columns: repeat(5, minmax(0, 1fr)) !important") && integrationStyles.includes(".lux-cert-results:has(+ .lux-cert-awards)"), "desktop certification cards are not arranged in five columns or pre-logo spacing remains");
assert(integrationStyles.includes('--lux-zh-headline: "KingHwa Old Song Site"') && read("zh/contact.html").includes('KingHwaOldSong-site.woff2'), "Chinese headings do not use the complete KingHwa subset");
assert(read("zh/about-us.html").includes('LuxurEatZhiSong-site.woff2') && integrationStyles.includes('html[lang^="zh"] .lux-cert-awards h2'), "Journal body typography is not bundled and award records are not explicitly KingHwa");
assert((read("zh/certification.html").match(/appennino\/.+?-certificate\.pdf/g) || []).length === 3 && integrationStyles.includes("flex-grow: 2.35") && integrationStyles.includes("figure:nth-child(-n + 2) { grid-column: span 3; }"), "three-certificate accordion or mobile 2+3 leadership grid is missing");
assert(read("zh/certification.html").includes("品牌与行业合作") && (read("zh/certification.html").match(/lux-cert-brand-row/g) || []).length === 1 && integrationStyles.includes("height: 410px;"), "brand partnership heading, logo row or compact certificate accordion is missing");
assert(integrationStyles.includes(".lux-cert-awards > header h2 { order: 2; }") && integrationStyles.includes(".lux-cert-partner-logo") && integrationStyles.includes("order: 1;") && integrationStyles.includes("flex-grow: 1.45;") && integrationStyles.includes("z-index: 3;"), "mobile Appennino logo ordering or centered certificate emphasis is missing");
assert(["luxureat.com", "caviareat.it", "truffleat.com", "ugolinigourmet.it"].every((host) => read("zh/certification.html").includes(`https://${host}/`)) && integrationStyles.includes("aspect-ratio: 3 / 4;") && integrationStyles.includes("padding: 32px 24px"), "brand links, certificate ratio or compact award spacing is missing");
assert(integrationStyles.includes("min-height: 410px;") && integrationStyles.includes("max-height: 410px;") && integrationStyles.includes("contain: layout paint;") && integrationStyles.includes("max-height: 390px;"), "certificate accordion height is not fully locked against image expansion");
assert(!read("assets/data/events.js").includes("TinCaviar") && !read("assets/cifie-changsha-2026.ics").includes("TinCaviar") && !read("assets/marca-china-2026.ics").includes("TinCaviar"), "event content still references TinCaviar");
assert(integrationStyles.includes('--lux-zh-body: "LuxurEat ZhiSong Site"') && read("zh/contact.html").includes('LuxurEatZhiSong-site.woff2'), "Chinese body copy does not use the complete ZhiSong subset");
assert(integrationStyles.includes('html[lang^="zh"] body *:not(.material-symbols-outlined)::before') && integrationStyles.includes('html[lang^="zh"] body *:not(.material-symbols-outlined)::after') && integrationStyles.includes('font-family: inherit !important'), "Chinese generated content does not inherit the current typography");
for (const file of require("node:fs").readdirSync("zh").filter((name) => name.endsWith(".html"))) {
  const page = read(`zh/${file}`);
  assert(/@font-face\{font-family:"(?:KingHwa|ZhiSong|LuxurEat ZhiSong)[^}]+font-display:swap/.test(page) && !/font-display:block/.test(page), `${file} can hide Chinese text while fonts load`);
}
const registeredTextFonts = [...integrationStyles.matchAll(/@font-face\s*\{[^}]*font-family:\s*"([^"]+)"/g)].map((match) => match[1]).filter((family) => !["Material Symbols Outlined", "LuxChinaMedia", "KingHwa Search", "ZhiSong Search"].includes(family));
assert(registeredTextFonts.length === 0, "shared CSS still registers stale text fonts");
for (const locale of ["zh", "en"]) {
  for (const name of require("node:fs").readdirSync(locale).filter((file) => file.endsWith(".html"))) {
    const faces = read(`${locale}/${name}`).match(/<style data-lux-critical-fonts>(.*?)<\/style>/s)?.[1] || "";
    const families = [...faces.matchAll(/@font-face\{font-family:"([^"]+)"/g)].map((match) => match[1]);
    assert(families.every((family) => locale === "en" ? ["Nyght Serif", "Spectral"].includes(family) : /KingHwa|ZhiSong/.test(family)), `${locale}/${name} registers an unapproved text font`);
  }
}
assert(integrationStyles.includes('MaterialSymbolsOutlined-subset.ttf'), "local Material Symbols subset is missing");
assert(["en", "zh"].flatMap((locale) => require("node:fs").readdirSync(locale).filter((name) => name.endsWith(".html")).map((name) => `${locale}/${name}`)).every((file) => !/<link\b[^>]*href=["']https:\/\/fonts\.googleapis\.com\//i.test(read(file))), "a page still depends on Google Fonts");
assert(read("zh/index.html").includes('KingHwaOldSong-home-critical.woff2') && read("zh/index.html").includes('KingHwaOldSong-home-complete.woff2') && read("zh/index.html").includes('class="lux-home-page '), "Chinese homepage does not use its critical and complete home font subsets");
assert(read("en/index.html").includes('NyghtSerif-home-critical.woff2') && read("en/index.html").includes('Spectral-home-critical.woff2') && read("en/index.html").includes('class="lux-home-page '), "English homepage does not use its reduced first-view fonts");
assert(!read("zh/index.html").includes('rel="preload" href="../assets/fonts/KingHwaOldSong-subset.woff2"'), "Chinese homepage still forces the full KingHwa font into the critical path");
assert(!require("node:fs").existsSync("assets/fonts/LanternMingA-subset.woff2") && !require("node:fs").existsSync("assets/fonts/LanternMing-SOURCE.md"), "retired font assets remain in the site bundle");
assert(integrationStyles.includes(".lux-info-icon:hover") && integrationStyles.includes("color: #9df5ec !important") && integrationStyles.includes("transform: scale(1.08)"), "gifting Lucide info icon interaction is incomplete");
assert(integrationStyles.includes('html[lang^="zh"] .lux-event-card-copy strong') && integrationStyles.includes("-webkit-text-stroke: .16px currentColor"), "Chinese event titles do not use the strengthened KingHwa treatment");
assert(integrationStyles.includes('html[lang^="zh"] body p.lux-footprint-video-title') && integrationStyles.includes('html[lang^="en"] body p.lux-footprint-video-title'), "contact footer title does not use the locale heading font");
assert(read("zh/index.html").includes('href="contact.html">联系我们</a>') && read("en/index.html").includes('href="contact.html">Contact Us</a>'), "homepage contact CTA is not localized");
assert(read("zh/index.html").includes('<h3>我们的产品</h3><p>浏览 LuxurEat') && read("zh/index.html").includes('<h3>商务合作</h3><p>面向经销、酒店餐饮、专业供应') && read("en/index.html").includes('<h3>Products</h3><p>Explore LuxurEat') && read("en/index.html").includes('<h3>Cooperation</h3><p>For distribution, hospitality, professional supply'), "homepage does not clearly distinguish the existing product and professional cooperation paths");
assert(["zh", "en"].every((locale) => read(`${locale}/index.html`).includes('class="lux-home-service-card" href="product.html"') && read(`${locale}/index.html`).includes('class="lux-home-service-card" href="cooperation.html"')), "homepage B2C/B2B entries do not use the existing Products and Cooperation destinations");
assert(integrationStyles.includes('.lux-home-topic-grid {') && integrationStyles.includes('grid-template-columns: repeat(3, minmax(0, 1fr))'), "homepage Italian food cards are not arranged in three desktop columns");
assert(/\.lux-topic-preview-card \{[\s\S]*?border-radius: 0;/.test(integrationStyles) && /\.lux-topic-preview-card:hover,[\s\S]*?border-radius: 22px;/.test(integrationStyles), "homepage Italian food cards do not transition from square to rounded corners on interaction");
for (const locale of ["zh", "en"]) {
  const topic = read(`${locale}/index.html`).match(/<div class="lux-home-topic-grid">([\s\S]*?)<\/div>\s*<\/div>\s*<\/section>/)?.[1] || "";
  assert((topic.match(/class="lux-topic-preview-card"/g) || []).length === 3, `${locale} homepage must have exactly three Italian topic cards`);
  assert(["blog.html", "certification.html", "new.html"].every((target) => topic.includes(`href="${target}"`)), `${locale} Italian topic cards have incorrect destinations`);
  assert(read(`${locale}/index.html`).includes('href="import-export-services.html#faq"'), `${locale} homepage FAQ link is missing`);
}
assert(integrationStyles.includes(".lux-selected-products-kicker") && integrationStyles.includes(".lux-home-editorial-kicker") && integrationStyles.includes(".lux-home-why-copy > span") && integrationStyles.includes(".lux-meet-map-card > span") && integrationStyles.includes("font-size: 11px !important") && integrationStyles.includes("letter-spacing: .28em !important"), "homepage eyebrow labels do not share the Maison Overview typography");
assert(integrationStyles.includes("#selected-products .lux-selected-products-kicker") && integrationStyles.includes("#gifting-editorial .lux-home-editorial-kicker") && integrationStyles.includes("font-size: 14px !important"), "title-case homepage labels are still optically undersized");
assert(integrationStyles.includes("font-size: 18px !important") && integrationStyles.includes("line-height: 27px !important") && integrationStyles.includes("white-space: nowrap") && integrationStyles.includes("writing-mode: horizontal-tb"), "homepage partnership CTA does not match Explore Partnership horizontally");
const allPageHtml = ["zh", "en"].flatMap((locale) => require("node:fs").readdirSync(locale).filter((name) => name.endsWith(".html")).map((name) => read(`${locale}/${name}`))).join("\n");
const materialIconTags = [...allPageHtml.matchAll(/<(?:span|i)\b[^>]*\bclass=["'][^"']*\bmaterial-symbols-outlined\b[^"']*["'][^>]*>\s*<\/(?:span|i)>/gi)].map((match) => match[0]);
assert(materialIconTags.length && materialIconTags.every((tag) => /\bdata-icon=["'][a-z0-9_]+["']/.test(tag) && /\btranslate=["']no["']/.test(tag) && /\baria-hidden=["']true["']/.test(tag)), "static material icons are not translation-safe empty graphics");
assert(!/<(?:span|i)\b[^>]*\bmaterial-symbols-outlined\b[^>]*>\s*[a-z0-9_]+\s*<\/(?:span|i)>/i.test(allPageHtml), "a static material icon still exposes translatable ligature text");
assert(!/<text\b/i.test(allPageHtml), "an inline SVG still exposes translatable text");
assert(!allPageHtml.includes("roberto@truffleat.com") && !allPageHtml.includes("roberto%40truffleat.com"), "obsolete Roberto email remains in page HTML");
assert(!allPageHtml.includes("?cc=") && !allPageHtml.includes("&cc="), "email links must not add a CC recipient");
assert(allPageHtml.includes('href="mailto:china@luxureat.com"') && allPageHtml.includes('href="mailto:roberto@ugolinigroup.com"'), "direct China and Roberto mail links are missing");
for (const locale of ["zh", "en"]) {
  const giftingHtml = read(`${locale}/cooperation.html`);
  assert(giftingHtml.includes('href="mailto:roberto@ugolinigroup.com?subject='), `${locale} generic gifting email action does not default to Roberto`);
}
assert(integrationStyles.includes(".lux-caviar-empty") && integrationStyles.includes("grid-row: 1"), "product empty state is not aligned with the filter panel");
assert(integrationStyles.includes("home-gifting-waves.webp"), "homepage partnership background is outdated");
assert(integrationStyles.includes(".lux-reader-image-button") && integrationStyles.includes("position: sticky"), "reader media or sticky contents styling is missing");
assert(read("assets/js/home-interactions.js").includes("set.cloneNode(true)") && read("assets/js/home-interactions.js").includes("section.scrollLeft"), "review strip must loop and support dragging");
assert(integrationStyles.includes("align-items: center") && integrationStyles.includes(".lux-recent-events-head > span"), "events and news heading copy is not vertically centered");
for (const locale of ["zh", "en"]) {
  const home = read(`${locale}/index.html`);
  assert(home.includes("lux-home-why-head") && home.includes("lux-home-partnership-manufacturing-gallery") && (home.match(/<video data-lux-autoplay/g) || []).length >= 2 && !home.includes("lux-home-why-orbit"), `${locale} homepage partnership layout is incomplete`);
  assert(!/<div class="lux-home-partnership-videos">[\s\S]*?<figcaption>/.test(home), `${locale} homepage partnership media captions remain`);
  const reviews = home.match(/<section class="lux-home-testimonials"[\s\S]*?<\/section>/)?.[0] || "";
  assert(reviews && (reviews.match(/class="lux-home-testimonial-card/g) || []).length === 10 && !/<h[1-6]\b/.test(reviews) && !/示例评价|Illustrative review/.test(reviews), `${locale} homepage needs ten untitled reviews`);
  assert(home.indexOf('class="lux-home-testimonials"') < home.indexOf('<!-- lux:footer:start -->') && home.indexOf('class="lux-home-testimonials"') > home.indexOf('id="partnership-process"'), `${locale} reviews are not between the process and footer`);
  assert(home.indexOf('class="lux-home-exhibitions"') < home.indexOf('id="services-overview"') && home.indexOf('class="lux-home-exhibitions"') > home.indexOf('id="meet-us"'), `${locale} exhibitions must appear before the services section`);
  assert(/data-lux-autoplay[^>]*class="lux-hero-video"[^>]*\bpreload="none"/.test(home), `${locale} homepage hero video does not defer transfer`);
  assert(home.includes("data-lux-deferred-scripts") && !home.includes('defer src="../assets/data/products.js'), `${locale} homepage noncritical scripts still block DOMContentLoaded`);
}
assert(accountRuntime.includes("data-lux-deferred-scripts"), "mobile-first-load script deferral logic is incomplete");
assert(!accountRuntime.includes("luxDeferredScripts.textContent") && accountRuntime.includes('window.LUXUREAT_SHARED?.catalogEndpoint') && accountRuntime.includes('loadCatalog("events")') && !/\.\.\/data\/(?:products|journal|events)\.js/.test(accountRuntime), "home lazy loading must use current WordPress metadata and code-only runtime scripts");
assert(accountRuntime.includes('event.target.closest?.("[data-reader-open]")') && accountRuntime.includes("trigger.click()"), "the first deferred article click is not replayed after its runtime loads");
assert(journalRuntime.includes('document.readyState === "loading"') && journalRuntime.includes("initLuxReader()"), "the reader runtime does not cover deferred and post-load initialization");
assert(productRuntime.includes('document.readyState === "complete"') && productRuntime.includes("initLuxProductDetails()"), "the product runtime does not cover deferred and post-load initialization");
assert(read("assets/js/academy.js").includes('document.readyState === "loading"'), "the academy runtime can initialize after its reader runtime");
assert(productRuntime.includes('key: "price-asc"') && productRuntime.includes('key: "price-desc"') && productRuntime.includes("lux-sort-selected-icon"), "bilingual price sorting or its Lucide selection icon is incomplete");
assert(integrationStyles.includes(".lux-about-story .lux-reader-quote") && integrationStyles.includes(".lux-reader-pull p") && integrationStyles.includes("grid-template-columns: 112px minmax(0, 1fr)"), "requested quote hierarchy or compact mobile product view is incomplete");
assert(integrationStyles.includes(".lux-footer .lux-footer-brand-main > p") && integrationStyles.includes("font-size: var(--lux-type-body-sm) !important"), "footer description does not match navigation sizing");
assert(sharedSeed.records.some(item => item.lang === 'en' && item.role === 'cookie-banner' && item.body.includes('>Cookie Policy</button>')) && sharedSeed.records.some(item => item.lang === 'zh' && item.role === 'cookie-banner' && item.body.includes('>Cookie政策</button>')), 'audited cookie policy labels are bilingual');
assert(sharedSeed.records.filter(item => item.role === 'cookie-banner').every(item => item.body.indexOf('data-cookie-choice="analytics"') < item.body.indexOf('data-cookie-choice="necessary"')), 'audited native cookie actions retain their order');
assert(coreScript.includes("Max-Age=31536000") && coreScript.includes("luxValidCookieConsents") && coreScript.includes('SameSite=Lax'), "cookie consent is not persisted safely across visits");
assert(newsletterStyles.includes("backdrop-filter:blur(16px)") && newsletterStyles.includes('html[lang^="zh"] body .lux-cookie-banner :is(p,button){font-family:var(--lux-zh-body)!important}') && newsletterStyles.includes('html[lang^="en"] body .lux-cookie-banner :is(p,button){font-family:var(--lux-en-body)!important}'), "cookie banner glass or locale typography is missing");
assert(newsletterStyles.includes("max-width:720px;margin-right:auto") && !newsletterStyles.includes("max-width:720px;margin-left:auto"), "cookie banner is not anchored to the lower-left corner");
assert(read("en/index.html").includes('href="about-us.html#reader-en-harvest" data-reader-open="en-harvest"') && read("zh/index.html").includes('href="about-us.html#reader-zh-harvest" data-reader-open="zh-harvest"'), "homepage Values UI lacks a native article fallback");
assert(accountRuntime.includes("else if (trigger.href) location.href = trigger.href"), "failed deferred reader loading has no native link fallback");
assert(integrationStyles.includes("z-index: 120 !important") && integrationStyles.includes("html[lang] body #luxureat-china .lux-about-program-lead h2") && integrationStyles.includes("clamp(34px, 4vw, 58px)") && integrationStyles.includes(".lux-recent-events-head > span"), "sort layering or requested bilingual typography is incomplete");
assert(integrationStyles.includes("clamp(22px, 2.2vw, 32px)"), "Chinese About closing statement does not use the reduced KingHwa treatment");
assert(integrationStyles.includes('html[lang^="en"] .lux-about-story .lux-reader-quote') && integrationStyles.includes("#consumer-needs .lux-about-program-grid h3") && integrationStyles.includes("#consumer-needs .lux-product-characteristics-note strong") && integrationStyles.includes("color: #d0ac2d !important"), "English About statement scale or bilingual consumer gold headings are incomplete");
assert(integrationStyles.includes("#mission-objectives .lux-about-program-grid h3") && integrationStyles.includes("-webkit-text-stroke: .6px #050505") && integrationStyles.includes("paint-order: stroke fill"), "bilingual mission headings do not use gold fill with a black outline");
assert(/\.lux-cert-awards header p a:hover,[\s\S]*?color:\s*#e9c349;[\s\S]*?text-decoration-color:\s*#e9c349;/s.test(integrationStyles), "certification partnership links do not turn gold on interaction");
assert(!read("zh/index.html").includes("<blockquote>品味的奢华") && !read("en/index.html").includes("<blockquote>The luxury of taste") && integrationStyles.includes("color: #004b47"), "homepage Maison copy or the deep-green Services label is incorrect");
assert(read("zh/cooperation.html").includes("lux-gifting-hero lux-standard-hero") && read("en/cooperation.html").includes("lux-gifting-hero lux-standard-hero") && integrationStyles.includes(".lux-gifting-hero .lux-hero-fade-both") && integrationStyles.includes("#000 100%"), "bilingual Gifting hero blend is incomplete");
const sharedHeroPages = ["about-us", "recipe", "brand", "blog", "certification", "cooperation", "contact"];
assert(read("zh/recipe.html").includes('data-recipe-library-app') && read("en/recipe.html").includes('data-recipe-library-app'), "bilingual unified recipe-library mounts are missing");
assert(journalRuntime.includes("renderRecipeLibrary") && journalRuntime.includes("data-recipe-region") && journalRuntime.includes("data-recipe-ingredient"), "recipe archive does not provide shared region and ingredient filtering");
assert(journalRuntime.includes('read: "阅读详情"') && journalRuntime.includes('class="lux-reader-cta"'), "recipe-library cards do not reuse the shared detail CTA");
assert(journalRuntime.includes('href="${href}" class="lux-recipe-library-card"') && journalRuntime.includes('id.replace(/^(?:zh|en)-recipe-/'), "recipe cards do not expose crawlable localized detail links");
assert(journalRuntime.includes("lux-recipe-product-link") && journalRuntime.includes('href="${escapeHtml(productHref)}"') && journalRuntime.includes('.lux-nav a[href$="product.html"], .lux-nav a[href$="/product/"]') && journalRuntime.includes('productUrl.searchParams.set("category", productCategories.join(","))'), "related recipe products do not reuse the localized product route and complete category filters");
assert(read("assets/css/rituals.css").includes(".lux-recipe-library-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:20px 12px}"), "mobile recipe library is not a two-column grid");
assert(journalRuntime.includes("article.productCategory ||") && read("assets/data/journal.js").includes('"sweet-bread-butter-caviar": "caviar"') && read("assets/data/journal.js").includes('"truffle-eggs": "truffle"'), "legacy recipes do not map to their matching product category");
assert(read("zh/product.html").includes('data-caviar-filter="truffle"') && read("zh/product.html").includes('data-caviar-filter="olive-oil"') && read("en/product.html").includes('data-caviar-filter="truffle"') && read("en/product.html").includes('data-caviar-filter="olive-oil"'), "the restored bilingual truffle and olive-oil product filters are missing");
assert(sharedHeroPages.every((page) => read(`zh/${page}.html`).includes("lux-page-top-hero") && read(`zh/${page}.html`).includes("lux-page-hero-content")), "Chinese editorial heroes do not use the shared structure");
assert(sharedHeroPages.every((page) => read(`en/${page}.html`).includes("lux-page-top-hero") && read(`en/${page}.html`).includes("lux-page-hero-content")), "English editorial heroes do not use the shared structure");
assert(integrationStyles.includes("gap: clamp(24px, 2.2vw, 32px) !important") && integrationStyles.includes("font-weight: 700 !important") && integrationStyles.includes("min-height: 100svh !important"), "shared non-home hero spacing, kicker weight, or viewport centering is incomplete");
const heroTailPages = ["new", "recipe", "brand", "blog", "certification", "cooperation", "contact"];
assert(heroTailPages.every((page) => read(`zh/${page}.html`).includes("lux-page-top-hero lux-hero-tail")) && heroTailPages.every((page) => read(`en/${page}.html`).includes("lux-page-top-hero lux-hero-tail")), "bilingual editorial hero tails are incomplete");
assert(integrationStyles.includes("--lux-hero-stem-height: clamp(96px, 12svh, 150px)") && integrationStyles.includes("padding-bottom: calc(48px + var(--lux-hero-stem-height))"), "editorial hero tail styling or whole-composition centering is incomplete");
assert(integrationStyles.includes(".lux-hero-tail .lux-page-hero-content > .lux-hero-support::before") && integrationStyles.includes("display: none"), "mobile editorial heroes still reserve space for the decorative stem");
assert(!read("zh/certification.html").includes('<div class="w-24 h-px bg-primary mx-auto"></div>') && !read("en/certification.html").includes('<div class="w-24 h-px bg-primary mx-auto"></div>'), "certification hero still contains a duplicate horizontal rule");
assert(!read("zh/product.html").includes("lux-page-top-hero") && read("zh/product.html").includes("items-center justify-end") && !read("en/product.html").includes("lux-page-top-hero") && read("en/product.html").includes("items-center justify-end"), "product heroes are not horizontally centered in their bottom-aligned layout");
assert(read("zh/product.html").indexOf("lux-product-count") < read("zh/product.html").indexOf("<header><strong>筛选条件") && read("en/product.html").indexOf("lux-product-count") < read("en/product.html").indexOf("<header><strong>Filter by"), "bilingual product counts are not above the filter headings");
assert(integrationStyles.includes("grid-template-rows: auto 1fr auto") && integrationStyles.includes(".lux-home-maison-head > div:first-child > span:first-child") && integrationStyles.includes("transform: translateY(1.7px)"), "Maison alignment is incomplete");
assert(!integrationStyles.includes(".lux-account-modal") && !integrationStyles.includes(".woocommerce-MyAccount-navigation"), "consumer account UI styling remains in the shared stylesheet");
assert(read("assets/fonts/ChineseTypography-SOURCE.md").includes("京華老宋体v3.0.ttf"), "KingHwa source metadata is not v3.0");
assert(integrationStyles.includes("html[lang] body .lux-hero-kicker") && integrationStyles.includes("html[lang] body .lux-hero-support"), "bilingual page-top hero copy does not share the homepage scale");
assert(accountRuntime.includes('document.querySelectorAll("#selected-products > .grid > .group")') && accountRuntime.includes("location.href = productLink.href"), "homepage product cards are not fully clickable");
assert(integrationStyles.includes("#selected-products > .grid > .group > div:last-child > p") && integrationStyles.includes("max-height: 0") && integrationStyles.includes("margin-bottom: 0 !important") && integrationStyles.includes("left: 32px"), "homepage product labels, names and purchase actions are not compactly left-aligned");
assert(integrationStyles.includes('html[lang^="zh"] :is(p, li, blockquote, figcaption, dt, dd)') && integrationStyles.includes("line-height: 1.75 !important"), "Chinese body copy does not use the enlarged reading scale");
assert(integrationStyles.includes('html[lang^="zh"] :is(#lux-reader-title') && integrationStyles.includes('html[lang] body p.lux-footprint-video-title'), "bilingual modal/contact title scale is incomplete");
const zhCaviar = read("zh/product.html");
assert(zhCaviar.includes("<strong>品味非凡</strong>") && zhCaviar.includes("<strong>合规可溯</strong>") && zhCaviar.includes("<strong>匠心臻选</strong>"), "Chinese product notes are outdated");
const zhCertification = read("zh/certification.html");
const enCertification = read("en/certification.html");
const enContact = read("en/contact.html");
const zhContact = read("zh/contact.html");
assert((enContact.match(/lux-country-icon/g) || []).length === 4 && (zhContact.match(/lux-country-icon/g) || []).length === 4, "Global Presence country-specific icons are incomplete");
assert(enContact.includes('d="M8 2h8l-1 7') && enContact.includes('d="m12 2 3.1 6.3') && enContact.includes('d="M12 17c-3-3') && enContact.includes('d="m6 8 6-5 6 5"'), "Global Presence country icons are not distinctive");
assert(zhCertification.includes(">品质与认证</h2>") && enCertification.includes(">Quality &amp; Certification</h2>"), "certification glossary title is not localized");
assert(zhCertification.includes('id="cert-leadership-title-zh">行业领先</h2>') && enCertification.includes('id="cert-leadership-title-en">Industry Leadership</h2>'), "bilingual Thailand industry-leadership section is missing");
assert((zhCertification.match(/\bsrc="\.\.\/assets\/media\/brand\/cert-thailand-leadership-[a-z]+\.webp"/g) || []).length === 5 && (enCertification.match(/\bsrc="\.\.\/assets\/media\/brand\/cert-thailand-leadership-[a-z]+\.webp"/g) || []).length === 5, "industry-leadership section must use all five supplied images");
const zhLeadership = zhCertification.match(/<section class="lux-cert-leadership"[\s\S]*?<\/section>/)?.[0] || "";
assert((zhLeadership.match(/<figure data-cert-hover-image data-partnership-image>/g) || []).length === 5 && integrationStyles.includes('.lux-cert-leadership-gallery figure:nth-child(-n + 2)') && integrationStyles.includes('.lux-cert-leadership-gallery figure:nth-child(n + 3)'), "industry-leadership images are not all interactive or arranged 2+3 on mobile");
assert(zhCertification.indexOf('id="cert-leadership-title-zh"') < zhCertification.indexOf('id="certification-glossary"'), "industry leadership must appear above Quality & Certification");
assert(zhCertification.includes("px-margin-mobile md:px-margin-desktop") && enCertification.includes("px-margin-mobile md:px-margin-desktop"), "certification main container still uses desktop padding on mobile");
assert((zhCertification.match(/data-cert-media-carousel/g) || []).length >= 2, "certification image carousels are incomplete");
assert(zhCertification.includes("quality-production-mobile.m4v") && enCertification.includes("quality-production-mobile.m4v") && read("assets/js/core.js").includes("const syncVideo"), "certification carousel video or viewport playback control is missing");
assert(zhCertification.includes("data-cert-quote-prev") && zhCertification.includes("data-cert-quote-next"), "certification quote controls are missing");
assert(!zhCertification.includes('aria-label="全球合作图片导航"') && !enCertification.includes('aria-label="Global partnership image navigation"'), "duplicate image-side quote controls remain");
assert(read("assets/js/certification-ui.js").includes('main.removeAttribute("srcset")') && read("assets/js/certification-ui.js").includes("main.srcset = preview.srcset"), "partnership gallery does not replace the responsive main-image source");
assert(accountRuntime.includes("function initLuxGiftScroller()") && accountRuntime.includes("grid.addEventListener(\"mouseleave\", start)"), "gifting catalogue autoplay is missing");
assert(journalRuntime.includes("aboutMount.querySelectorAll(\"[data-about-carousel]\")"), "About Us carousel autoplay is missing");
assert(sharedSeed.records.some(item => item.lang === 'en' && item.role === 'event-atlas' && item.body.includes('<h2>Meet Us</h2>')) && read('assets/js/events.js').includes('window.LUXUREAT_SHARED?.eventAtlasHtml'), 'exhibition atlas native seed and WordPress reader are connected');
assert(integrationStyles.includes('font-family: "Material Symbols Outlined" !important'), "material icon font is not protected");
assert(integrationStyles.includes('.material-symbols-outlined::before') && integrationStyles.includes('content: attr(data-icon)'), "material icons do not render from non-translatable attributes");
assert(!/<span\b[^>]*\bmaterial-symbols-outlined\b[^>]*>\s*[a-z0-9_]+\s*<\/span>/i.test(productRuntime + journalRuntime), "a dynamic material icon still exposes translatable ligature text");
assert(integrationStyles.includes('font-size: 18px !important') && integrationStyles.includes('line-height: 1.65 !important'), "English body copy does not meet the enlarged reading scale");
assert(read("assets/data/products.js").includes("subtitle: chinese") && !integrationStyles.includes('html[lang^="en"] body [lang^="zh"]') && !read("en/product.html").includes('font-family:"KingHwa Old Song Site"'), "English interface registers a Chinese text font");
const zhBlog = read("zh/blog.html");
assert(zhBlog.includes("从松露、鱼子酱与橄榄油，到美食词典、生产者与产地故事"), "Chinese Blog kicker is outdated");
const academyRuntime = read("assets/js/academy.js");
assert(academyRuntime.includes("loadAcademyArticle") && academyRuntime.includes("academy-articles/") && academyRuntime.includes("trigger.click()"), "academy reader data is not loaded one article at a time and replayed on demand");
assert(!zhBlog.includes("assets/data/academy.js") && !zhBlog.includes("assets/data/academy-columns.js") && !zhBlog.includes("assets/data/journal.js") && zhBlog.includes("assets/data/academy-index.js"), "Blog still downloads full article data before interaction");
assert(academyRuntime.includes('culture: "探索意大利"') && academyRuntime.includes('olive: "橄榄油学院"') && academyRuntime.includes('gelato: "意式手工冰淇淋"'), "Chinese Explore Italy topics are missing");
assert(!zhBlog.includes("对于希望全面了解这种奢华食品每一处细微差别的人来说"), "obsolete Chinese Blog paragraph remains");
assert(read("assets/css/journal.css").includes("scroll-margin-top:96px"), "Brand Promise does not land below the fixed header");
const ritualStyles = read("assets/css/rituals.css");
assert(ritualStyles.includes("border-color:#fff;color:#fff") && ritualStyles.includes(".lux-reader-cta:hover") && ritualStyles.includes("border-color:#81d8d0;color:#81d8d0"), "recipe-library detail CTA does not change from white to Tiffany on direct hover");
assert(allPageHtml.includes('class="lux-newsletter"') && ["zh", "en"].every((locale) => read(`${locale}/index.html`).includes("data-newsletter-form")), "bilingual footer newsletter is missing");
assert(engagementRuntime.includes("createLuxBotProof") && engagementRuntime.includes('action", "luxureat_newsletter"') && engagementRuntime.includes("LuxureatNewsletter") && engagementRuntime.includes("newsletter.nonce"), "newsletter validation or secure submission runtime is incomplete");
const themeBuilder = read("scripts/build-luxureat-theme.mjs");
assert(themeBuilder.includes("luxureat_static_newsletter_ajax") && themeBuilder.includes("send_confirmation_email' => true"), "newsletter endpoint does not use verified MailPoet subscription");
assert(integrationStyles.includes('html[lang^="en"] body .lux-hero-support') && integrationStyles.includes("font-weight: 400 !important"), "English page-top support copy is still bold");
assert(integrationStyles.includes('html[lang] body .lux-home-hero-actions .lux-home-hero-action') && integrationStyles.includes("border-bottom: 1px solid currentColor !important") && integrationStyles.includes("color: #e9c349 !important") && integrationStyles.includes("transform: scale(1.035)"), "bilingual homepage hero actions do not use the requested underline and gold hover treatment");
assert(accountRuntime.includes('classList.toggle("is-light-surface", Boolean(document.querySelector(".lux-article-page")))') && integrationStyles.includes(".lux-lang > a, .lux-lang > span") && integrationStyles.includes("color: #101010") && integrationStyles.includes("mix-blend-mode: normal") && integrationStyles.includes("filter: none"), "light article pages do not switch every transparent-header item to black");
assert(engagementRuntime.includes("正在准备确认邮件") && engagementRuntime.includes("Preparing your confirmation email") && engagementRuntime.includes('email.setAttribute("aria-invalid", "true")'), "newsletter feedback is not bilingual or accessible");
assert(!engagementRuntime.includes("const luxEscapeCoreHtml"), "deferred engagement runtime redeclares a core global and cannot load");
assert(themeBuilder.includes("state' => 'confirmation_sent'") && !themeBuilder.includes("state' => 'already_subscribed'"), "newsletter endpoint exposes subscriber state");

console.log("content architecture verification passed");
