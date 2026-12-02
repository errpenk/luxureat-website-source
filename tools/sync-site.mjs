import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import vm from "node:vm";
import sharp from "sharp";
import { assetVersion, contact, footer, navigation, pages, scripts } from "../site.config.mjs";
import { searchIndexes } from "./search-index.mjs";

const rootArg = process.argv.slice(2).find((argument) => !argument.startsWith("--"));
const root = path.resolve(rootArg || process.cwd());
const check = process.argv.includes("--check");

const esc = (value) => String(value).replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);
const slugFor = (item, lang) => item[`${lang}Slug`];
const link = (slug) => `${slug}.html`;

function seoFor(page) {
  const robots = page.indexable === false ? '\n<meta name="robots" content="noindex,follow">' : "";
  return `<!-- lux:seo:start -->\n<title>${esc(page.seo.title)}</title>\n<meta name="description" content="${esc(page.seo.description)}">${robots}\n<!-- lux:seo:end -->`;
}

function headerFor(page) {
  const { lang, key } = page;
  const otherLang = lang === "zh" ? "en" : "zh";
  const counterpart = pages.find((item) => item.lang === otherLang && item.key === key) || pages.find((item) => item.lang === otherLang && item.key === "home");
  const nav = navigation.map((item) => `<a${item.key === key || (key === "new" && item.key === "products") ? ' class="active"' : ""} href="${link(slugFor(item, lang))}">${esc(item[lang])}</a>`).join("");
  const labels = lang === "zh"
    ? { nav: "navigation", open: "关闭", closed: "菜单", menu: "菜单" }
    : { nav: "navigation", open: "Close", closed: "Menu", menu: "Menu" };
  const zhLink = lang === "zh" ? "#" : `../zh/${counterpart.slug}.html`;
  const enLink = lang === "en" ? "#" : `../en/${counterpart.slug}.html`;

  return `<!-- lux:header:start -->
<header class="lux-header">
  <a class="lux-brand" href="index.html"><img width="64" height="64" loading="eager" fetchpriority="high" decoding="async" src="../assets/media/brand/luxureat-logo-64.webp" srcset="../assets/media/brand/luxureat-logo-64.webp 64w, ../assets/media/brand/luxureat-logo-96.webp 96w" sizes="(max-width: 1080px) 96px, 64px" alt="LuxurEat"></a>
  <nav class="lux-nav" aria-label="${labels.nav}">${nav}</nav>
  <div class="lux-actions">
    <button class="lux-icon-action lux-global-search-trigger" type="button" data-global-search-open aria-label="${lang === "zh" ? "全站搜索" : "Search site"}" aria-haspopup="dialog"><svg class="lux-lucide" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg></button>
    <span class="lux-lang"><a${lang === "zh" ? ' class="active"' : ""} href="${zhLink}">ZH</a><span>/</span><a${lang === "en" ? ' class="active"' : ""} href="${enLink}">EN</a></span>
    <button class="lux-menu" type="button" data-open="${labels.open}" data-closed="${labels.closed}" aria-expanded="false">${labels.menu}</button>
  </div>
</header>
<!-- lux:header:end -->`;
}

function footerFor(page) {
  const { lang } = page;
  const copy = footer[lang];
  const nav = navigation.map((item) => `<a href="${link(slugFor(item, lang))}"${item.key === page.key || (page.key === "new" && item.key === "products") ? ' aria-current="page"' : ""}>${esc(item[lang])}</a>`).join("");
  const social = lang === "zh"
    ? '<a href="https://xhslink.com/m/AfATtrqiQvu" target="_blank" rel="noopener"><img loading="eager" fetchpriority="low" decoding="async" src="../assets/media/social/rednote.svg" alt="">小红书</a><button type="button" data-footer-modal="wechat"><img loading="eager" fetchpriority="low" decoding="async" src="../assets/media/social/wechat.svg" alt="">微信</button><a href="https://v.douyin.com/9H5RI6LEdaU" target="_blank" rel="noopener"><img loading="eager" fetchpriority="low" decoding="async" src="../assets/media/social/douyin.svg" alt="">抖音</a><a href="https://weibo.com/u/6353448966" target="_blank" rel="noopener"><img loading="eager" fetchpriority="low" decoding="async" src="../assets/media/social/weibo.svg" alt="">微博</a>'
    : '<a href="https://xhslink.com/m/AfATtrqiQvu" target="_blank" rel="noopener"><img loading="eager" fetchpriority="low" decoding="async" src="../assets/media/social/rednote.svg" alt="">Rednote</a><button type="button" data-footer-modal="wechat"><img loading="eager" fetchpriority="low" decoding="async" src="../assets/media/social/wechat.svg" alt="">WeChat</button><a href="https://v.douyin.com/9H5RI6LEdaU" target="_blank" rel="noopener"><img loading="eager" fetchpriority="low" decoding="async" src="../assets/media/social/douyin.svg" alt="">Douyin</a><a href="https://weibo.com/u/6353448966" target="_blank" rel="noopener"><img loading="eager" fetchpriority="low" decoding="async" src="../assets/media/social/weibo.svg" alt="">Weibo</a>';
  const legalIcons = {
  "privacy": "<svg class=\"lux-lucide lux-inline-icon\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.68 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1z\"></path></svg>",
  "cookie": "<svg class=\"lux-lucide lux-inline-icon\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5\"></path><circle cx=\"8.5\" cy=\"8.5\" r=\".5\" fill=\"currentColor\"></circle><circle cx=\"9\" cy=\"15\" r=\".5\" fill=\"currentColor\"></circle><circle cx=\"15\" cy=\"13\" r=\".5\" fill=\"currentColor\"></circle></svg>",
  "terms": "<svg class=\"lux-lucide lux-inline-icon\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z\"></path><path d=\"M14 2v4a2 2 0 0 0 2 2h4\"></path><path d=\"M10 9H8\"></path><path d=\"M16 13H8\"></path><path d=\"M16 17H8\"></path></svg>",
  "shipping": "<svg class=\"lux-lucide lux-inline-icon\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2\"></path><path d=\"M15 18H9\"></path><path d=\"M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14\"></path><circle cx=\"17\" cy=\"18\" r=\"2\"></circle><circle cx=\"7\" cy=\"18\" r=\"2\"></circle></svg>"
};
  const legal = copy.legal.map(([id, label]) => `<button type="button" class="lux-with-icon" data-footer-modal="${id}">${legalIcons[id]}${label}</button>`).join("");
  const newsletter = copy.newsletter;
  const strictEnglishFonts = page.key === "market-insights" && lang === "en";
  const newsletterHeading = strictEnglishFonts ? newsletter.heading.replace(/\s*\(露意膳\)/g, "") : newsletter.heading;
  const footerDescription = strictEnglishFonts ? copy.description.replace(/\s*\(露意膳\)/g, "") : copy.description;
  const newsletterIcon = "newsletter-envelope.svg";

  const markup = `<!-- lux:footer:start -->
<section class="lux-newsletter" aria-labelledby="lux-newsletter-title-${lang}">
  <div class="lux-newsletter-inner">
    <div class="lux-newsletter-intro"><img class="lux-newsletter-icon" loading="eager" fetchpriority="low" decoding="async" src="../assets/media/brand/${newsletterIcon}" alt="" aria-hidden="true"><div class="lux-newsletter-copy"><h2 id="lux-newsletter-title-${lang}">${newsletterHeading}</h2><p>${newsletter.body}</p></div></div>
    <form class="lux-newsletter-form" data-newsletter-form novalidate>
      <label class="lux-visually-hidden" for="lux-newsletter-email-${lang}">${newsletter.placeholder}</label>
      <div><input id="lux-newsletter-email-${lang}" name="email" type="email" autocomplete="email" maxlength="120" placeholder="${newsletter.placeholder}"><button type="submit">${newsletter.button}</button></div>
      <input name="company" type="text" tabindex="-1" autocomplete="off" hidden aria-hidden="true">
      <p data-newsletter-feedback role="status" aria-live="polite" data-invalid="${newsletter.invalid}"></p>
    </form>
  </div>
</section>
<footer class="lux-footer">
  <div class="lux-footer-grid">
    <div class="lux-footer-brand"><div class="lux-footer-brand-main"><img loading="eager" fetchpriority="low" decoding="async" src="../assets/media/brand/luxureat-logo.png" alt="LuxurEat"><p>${footerDescription}</p></div><div class="lux-footer-legal">${legal}</div></div>
    <nav>${nav}</nav>
    <div class="lux-footer-social">${social}</div>
    <div><a href="mailto:${contact.email}">${contact.email}</a><a href="mailto:${contact.secondaryEmail}">${contact.secondaryEmail}</a><a href="tel:${contact.phoneHref}">${contact.phone}</a></div>
  </div>
  <div class="lux-footer-bottom">${copy.copyright}${page.key === "home" ? '<a class="lux-footer-partner" href="http://www.uha-uha.cn" target="_blank" rel="noopener">悠哈软糖</a>' : ""}</div>
</footer>
<!-- lux:footer:end -->`;
  return page.key === "market-insights"
    ? markup.replaceAll('loading="eager" fetchpriority="low"', 'loading="lazy" fetchpriority="low"')
    : markup;
}

function scriptsFor(page) {
  const eager = page.key === "home" ? page.scripts.filter((handle) => ["image-variants", "core", "content-links", "search", "chat", "home-interactions", "buy-soon"].includes(handle)) : page.scripts;
  const lazy = page.key === "home" ? page.scripts.filter((handle) => !["image-variants", "core", "content-links", "search", "chat", "home-interactions", "buy-soon"].includes(handle)) : [];
  const galleryPage = ["gallery", "news"].includes(page.key);
  const tags = eager.map((handle) => `<script defer src="../${scripts[handle].src}?v=${assetVersion}${handle === "core" ? "-mobile-prefetch2-menu3-metrics1-wechat-contact1-back-to-top-scrollpane1-media2-product-copy7-pagination2-hero1" : handle === "search" ? "-global-search7" : handle === "home-interactions" ? "-flavour8-marquee4" : handle === "events" && page.key === "home" ? "-exhibition-strip1" : handle === "journal" ? `-reader-date1-lead1-card-images3${page.key === "rituals" ? "-recipe-videos4" : ""}` : page.key === "rituals" && handle === "journal-data" ? "-recipe-videos4" : handle === "products" ? "-video-refresh2-wechat3-product-quote2-product-copy7-caviar1" : page.key === "products" && handle === "product-data" ? "-video-refresh3-product-copy7-caviar1" : handle === "brand-news-data" ? "-fuyuan-tincaviar-name1" : handle === "brand" ? "-wechat-contact1" : ["gallery-data"].includes(handle) ? "-gallery21" : galleryPage && ["event-data", "brand-news-data", "journal"].includes(handle) ? "-gallery18" : ""}"></script>`).join("\n");
  const deferred = lazy.length
    ? '\n<script type="application/json" data-lux-deferred-scripts></script>'
    : "";
  return `<!-- lux:scripts:start -->\n${tags}${deferred}\n<!-- lux:scripts:end -->`;
}

function replaceRegion(html, name, fallback, replacement) {
  const marked = new RegExp(`<!-- lux:${name}:start -->[\\s\\S]*?<!-- lux:${name}:end -->`);
  if (marked.test(html)) return html.replace(marked, replacement);
  if (!fallback.test(html)) throw new Error(`Cannot find ${name} region`);
  return html.replace(fallback, replacement);
}

function protectMaterialIconMarkup(html) {
  return html.replace(/<(span|i)\b([^>]*\bclass=["'][^"']*\bmaterial-symbols-outlined\b[^"']*["'][^>]*)>\s*([a-z0-9_]+)\s*<\/\1>/gi, (_match, tag, attrs, icon) => {
    const cleanAttrs = attrs.replace(/\s(?:data-icon|aria-hidden|translate)=["'][^"']*["']/gi, "");
    return `<${tag}${cleanAttrs} data-icon="${icon}" aria-hidden="true" translate="no"></${tag}>`;
  });
}

function addMobileImageSources(file, html, dimensions) {
  return html.replace(/<img\b[^>]*>/gi, (tag) => {
    const source = tag.match(/\s(?:data-lux-src|src)=["'](\.\.\/assets\/media\/[^"']+\.(?:webp|png|jpe?g))["']/i)?.[1];
    if (!source) return tag;
    const mobile = tag.match(/\bdata-lux-mobile-src=["']([^"']+)["']/i)?.[1]
      || ["-mobile.webp", "-720.webp"]
        .map((suffix) => source.replace(/\.(?:avif|webp|png|jpe?g)$/i, suffix))
        .find((candidate) => fs.existsSync(path.resolve(path.dirname(file), candidate)));
    if (!mobile) return tag;
    if (!fs.existsSync(path.resolve(path.dirname(file), mobile.split(/[?#]/, 1)[0]))) return tag;
    let output = /\bdata-lux-mobile-src=/.test(tag)
      ? tag
      : tag.replace(/^<img\b/i, `<img data-lux-mobile-src="${mobile}"`);
    if (!/\bdata-lux-src=/.test(output)) {
      const mobileWidth = dimensions.get(mobile.split(/[?#]/, 1)[0])?.[0];
      const desktopWidth = dimensions.get(source)?.[0];
      if (mobileWidth && desktopWidth) {
        const srcset = `srcset="${mobile} ${mobileWidth}w, ${source} ${desktopWidth}w"`;
        output = /\bsrcset=["'][^"']*["']/i.test(output)
          ? output.replace(/\bsrcset=["'][^"']*["']/i, srcset)
          : output.replace(/^<img\b/i, `<img ${srcset} sizes="100vw"`);
      }
    }
    return output;
  });
}

function mediaFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? mediaFiles(file) : [file];
  });
}

async function buildImageDimensions() {
  const mediaRoot = path.join(root, "assets/media");
  const rasterFiles = mediaFiles(mediaRoot).filter((file) => /\.(?:avif|gif|jpe?g|png|webp)$/i.test(file));
  const entries = await Promise.all(rasterFiles.map(async (file) => {
    const { width, height } = await sharp(file).metadata();
    const key = `../${path.relative(root, file).split(path.sep).join("/")}`;
    return [key, width && height ? [width, height] : null];
  }));
  const dimensions = new Map(entries.filter(([, size]) => size));
  for (const file of mediaFiles(mediaRoot).filter((item) => /\.svg$/i.test(item))) {
    const svg = fs.readFileSync(file, "utf8");
    const viewBox = svg.match(/\bviewBox=["']\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)\s*["']/i);
    const width = svg.match(/\bwidth=["']([\d.]+)(?:px)?["']/i)?.[1] || viewBox?.[1];
    const height = svg.match(/\bheight=["']([\d.]+)(?:px)?["']/i)?.[1] || viewBox?.[2];
    if (width && height) dimensions.set(`../${path.relative(root, file).split(path.sep).join("/")}`, [Math.round(width), Math.round(height)]);
  }
  return dimensions;
}

function addImageDimensions(html, dimensions) {
  return html.replace(/<img\b[^>]*>/gi, (tag) => {
    if (/\bwidth=["']\d+["']/i.test(tag) && /\bheight=["']\d+["']/i.test(tag)) return tag;
    const source = tag.match(/\bdata-lux-src=["']([^"']+)["']/i)?.[1]
      || tag.match(/\bsrc=["']([^"']+)["']/i)?.[1];
    const size = dimensions.get(source?.split(/[?#]/, 1)[0]);
    if (!size) return tag;
    return tag.replace(/^<img\b/i, `<img width="${size[0]}" height="${size[1]}"`);
  });
}

function deferHeroVideos(html) {
  return html.replace(/<video\b[\s\S]*?<\/video>/gi, (tag) => {
    if (!/\blux-hero-video\b|\bdata-lux-autoplay\b|\sautoplay\b/i.test(tag)) return tag;
    const deferred = tag
      .replace(/\sautoplay(?:=["'][^"']*["'])?/i, "")
      .replace(/(?:\sdata-lux-autoplay)+/gi, " data-lux-autoplay")
      .replace(/\spreload=["'][^"']*["']/i, ' preload="none"')
      .replace(/\ssrc=/gi, " data-src=");
    return /\bdata-lux-autoplay\b/i.test(deferred)
      ? deferred
      : deferred.replace(/^<video\b/i, '<video data-lux-autoplay');
  });
}

function fontPreloads(page) {
  const zhCritical = {
    home: ["KingHwaOldSong-home-critical.woff2", "LuxurEatZhiSong-hero-critical.woff2"],
    journal: ["KingHwaOldSong-journal-critical.woff2", "LuxurEatZhiSong-journal-critical.woff2"],
    products: ["KingHwaOldSong-caviar-critical.woff2", "LuxurEatZhiSong-caviar-critical.woff2"],
    new: ["KingHwaOldSong-news-critical.woff2", "LuxurEatZhiSong-news-critical.woff2"],
    rituals: ["KingHwaOldSong-rituals-critical.woff2", "LuxurEatZhiSong-rituals-critical.woff2"],
    news: ["KingHwaOldSong-news-critical.woff2", "LuxurEatZhiSong-news-critical.woff2"],
    gallery: ["KingHwaOldSong-news-critical.woff2", "LuxurEatZhiSong-news-critical.woff2"],
    blog: ["KingHwaOldSong-blog-critical.woff2", "LuxurEatZhiSong-blog-critical.woff2"],
    certification: ["KingHwaOldSong-certification-critical.woff2", "LuxurEatZhiSong-certification-critical.woff2"],
    gifting: ["KingHwaOldSong-gifting-critical.woff2", "LuxurEatZhiSong-gifting-critical.woff2"],
    "market-insights": ["KingHwaOldSong-certification-critical.woff2", "LuxurEatZhiSong-certification-critical.woff2"],
    "import-export": ["KingHwaOldSong-gifting-critical.woff2", "LuxurEatZhiSong-gifting-critical.woff2"],
    contact: ["KingHwaOldSong-contact-critical.woff2", "LuxurEatZhiSong-contact-critical.woff2"],
  };
  const critical = zhCritical[page.key] || zhCritical.home;
  const marketFonts = page.lang === "zh"
    ? [
      ["KingHwaOldSong-market-hero-critical.woff2", "KingHwa Market Hero Critical", 700],
      ["KingHwaOldSong-market-critical.woff2", "KingHwa Market Critical", 700, "normal", false],
      ["LuxurEatZhiSong-market-critical.woff2", "LuxurEat ZhiSong Site", 400],
      ["KingHwaOldSong-site.woff2", "KingHwa Old Song Site", 700, "normal", false],
    ]
    : [
      ["NyghtSerif-Regular-market.woff2", "Nyght Serif", 400],
      ["Spectral-Regular-market.woff2", "Spectral", 400],
      ["NyghtSerif-Bold-market.woff2", "Nyght Serif", 700, "normal", false],
      ["Spectral-Light-market.woff2", "Spectral", 300, "normal", false],
      ["Spectral-SemiBold-market.woff2", "Spectral", 600, "normal", false],
    ];
  const fonts = page.key === "market-insights" ? marketFonts : page.lang === "zh"
    ? [
      ...(page.key === "home" ? [["KingHwaOldSong-hero-critical.woff2", "KingHwa Hero Critical", 700]] : []),
      [critical[0], "KingHwa Page Critical", 700, "normal", page.key !== "home"],
      ...(page.key === "products" ? [["KingHwaOldSong-labels-critical.woff2", "KingHwa Labels Critical", 700, "normal", false]] : []),
      [page.key === "home" ? "KingHwaOldSong-home-complete.woff2" : "KingHwaOldSong-site.woff2", "KingHwa Old Song Site", 700, "normal", false],
      ...(page.key === "home" ? [["KingHwaOldSong-home-reader-extra.woff2", "KingHwa Home Reader Extra", 700, "normal", false]] : []),
      ...(page.key === "home" ? [["LuxurEatZhiSong-hero-critical.woff2", "ZhiSong Hero Critical", 400]] : []),
      [critical[1], "ZhiSong Page Critical", 400, "normal", page.key !== "home"],
      [page.key === "home" ? "LuxurEatZhiSong-home-complete.woff2" : "LuxurEatZhiSong-site.woff2", "LuxurEat ZhiSong Site", 400, "normal", false],
    ]
    : page.key === "home"
      ? [
        ["NyghtSerif-home-critical.woff2", "Nyght Serif", 400],
        ["Spectral-home-critical.woff2", "Spectral", 400],
        ["Spectral-SemiBold-market.woff2", "Spectral", 600],
      ]
      : [
        ["NyghtSerif-Regular.woff2", "Nyght Serif", 400],
        ["Spectral-Regular.woff2", "Spectral", 400],
        ["NyghtSerif-RegularItalic.woff2", "Nyght Serif", 400, "italic", false],
        ["NyghtSerif-Bold.woff2", "Nyght Serif", 700, "normal", false],
        ["Spectral-Italic.woff2", "Spectral", 400, "italic", false],
        ["Spectral-Light.woff2", "Spectral", 300, "normal", false],
        ["Spectral-SemiBold.woff2", "Spectral", 600, "normal", false],
      ];
  const versionFor = (font) => font === "KingHwaOldSong-gifting-critical.woff2" ? `${assetVersion}-china1` : font === "KingHwaOldSong-home-reader-extra.woff2" ? `${assetVersion}-home-reader1` : ["KingHwaOldSong-site.woff2", "LuxurEatZhiSong-site.woff2"].includes(font) ? `${assetVersion}-site-font7` : ["KingHwaOldSong-home-complete.woff2", "LuxurEatZhiSong-home-complete.woff2"].includes(font) ? `${assetVersion}-home-font7` : ["KingHwaOldSong-home-critical.woff2", "LuxurEatZhiSong-hero-critical.woff2", "KingHwaOldSong-hero-critical.woff2"].includes(font) ? `${assetVersion}-home-font5` : assetVersion;
  const preloadFonts = fonts.filter(([, , , , preload = true]) => preload);
  const links = [
    ...(page.key === "market-insights" ? [
      `<link rel="preload" href="../assets/media/market-services/china-market-hero-mobile.webp" as="image" type="image/webp" media="(max-width: 640px)" fetchpriority="high">`,
      `<link rel="preload" href="../assets/media/market-services/china-market-hero.webp" as="image" type="image/webp" media="(min-width: 641px)" fetchpriority="high">`,
    ] : []),
    ...(page.key === "import-export" ? [
      `<link rel="preload" href="../assets/media/market-services/china-services-hero-mobile.webp" as="image" type="image/webp" media="(max-width: 640px)" fetchpriority="high">`,
      `<link rel="preload" href="../assets/media/market-services/china-services-hero.webp" as="image" type="image/webp" media="(min-width: 641px)" fetchpriority="high">`,
    ] : []),
    ...preloadFonts.map(([font]) => `<link rel="preload" href="../assets/fonts/${font}?v=${versionFor(font)}" as="font" type="font/woff2" crossorigin>`),
    ...(["home", "market-insights"].includes(page.key) ? [] : [`<link rel="preload" href="../assets/fonts/MaterialSymbolsOutlined-subset.ttf?v=${assetVersion}" as="font" type="font/ttf" crossorigin>`]),
  ].join("\n");
  const faces = fonts.map(([font, family, weight, style = "normal"]) => {
    return `@font-face{font-family:"${family}";src:url("../assets/fonts/${font}?v=${versionFor(font)}") format("woff2");font-weight:${weight};font-style:${style};font-display:swap}`;
  }).join("");
  const headlineFonts = page.key === "products"
    ? '"KingHwa Page Critical","KingHwa Labels Critical","KingHwa Old Song Site"'
    : page.key === "home" ? '"KingHwa Page Critical","KingHwa Old Song Site","KingHwa Home Reader Extra"' : '"KingHwa Page Critical","KingHwa Old Song Site"';
  const localeFonts = page.lang === "zh" ? page.key === "market-insights"
    ? `html[lang^="zh"]{--lux-page-heading:"KingHwa Market Hero Critical","KingHwa Market Critical"!important;--lux-zh-headline:"KingHwa Market Hero Critical","KingHwa Market Critical"!important;--lux-zh-body:"LuxurEat ZhiSong Site"!important}`
    : `html[lang^="zh"]{--lux-page-heading:${headlineFonts}!important;--lux-zh-headline:${headlineFonts}!important;--lux-zh-body:"ZhiSong Page Critical","LuxurEat ZhiSong Site"!important}${page.key === "home" ? 'html[lang^="zh"] .lux-home-hero{--lux-zh-headline:"KingHwa Hero Critical","KingHwa Page Critical","KingHwa Old Song Site"}html[lang^="zh"] body :is(.lux-header,.lux-home-hero,.lux-cookie-banner) :is(p,a,span,button){font-family:"ZhiSong Hero Critical","ZhiSong Page Critical","LuxurEat ZhiSong Site"!important}' : ""}` : "";
  return `<!-- lux:fonts:start -->\n${links}\n<style data-lux-critical-fonts>${faces}${localeFonts}</style>\n<!-- lux:fonts:end -->`;
}

function render(page, dimensions) {
  const file = path.join(root, page.file);
  let html = fs.readFileSync(file, "utf8");
  if (/<!-- lux:seo:start -->[\s\S]*?<!-- lux:seo:end -->/.test(html)) {
    html = html.replace(/<!-- lux:seo:start -->[\s\S]*?<!-- lux:seo:end -->/, seoFor(page));
  } else {
    html = html
      .replace(/<title\b[^>]*>[\s\S]*?<\/title>\s*/i, "")
      .replace(/<meta\b(?=[^>]*\bname=["']description["'])[^>]*>\s*/i, "")
      .replace(/(<meta\b(?=[^>]*\bname=["']viewport["'])[^>]*>)/i, `$1\n${seoFor(page)}`);
  }
  html = replaceRegion(html, "header", /<header class="lux-header">[\s\S]*?<\/header>/, headerFor(page));
  html = replaceRegion(html, "footer", /<footer class="lux-footer">[\s\S]*?<\/footer>/, footerFor(page));
  html = replaceRegion(html, "scripts", /(?:\s*<script src="\.\.\/assets\/[^\"]+"><\/script>)+(?=\s*<\/body>)/, `\n${scriptsFor(page)}`);
  html = html.replace(/\n+(?=<!-- lux:scripts:start -->)/, "\n");
  const italicPage = page.lang === "zh" && ["journal", "rituals", "gallery", "certification", "market-insights", "contact"].includes(page.key);
  const integrationVersion = `${page.key === "rituals" ? "-recipe-pagination2-recipe-videos4" : ["gallery", "news"].includes(page.key) ? "-gallery18" : "-desktop-nav3"}-menu-scroll1-reader-lead1-wechat-contact6-gallery-thumbs-center1-product-quote-row2-product-mobile-thumbs-center1-mobile-editorial10-${page.key === "home" ? "stable4" : "stable3"}-search7-ui1${italicPage ? "-final-italic1" : ""}`;
  html = html.replace(/(\.\.\/(?:assets\/css\/[^"']+\.css|integration\.css))\?v=[^"']+/g, (_match, asset) => `${asset}?v=${assetVersion}${asset.endsWith("integration.css") ? integrationVersion : asset.endsWith("journal.css") ? "-featured-layout2" : asset.endsWith("import-export-catalogues.css") ? "-brand3" : asset.endsWith("gallery-viewer.css") ? "-gallery21-final-italic1" : asset.endsWith("market-services.css") && page.lang === "zh" && page.key === "market-insights" ? "-final-italic1" : asset.endsWith("rituals.css") ? "-recipe2" : asset.endsWith("home-editorial.css") ? "-ugolini20-topic-layout7-partnership3-marquee7" : asset.endsWith("mobile-sections.css") ? "-wide-last3" : ""}`);
  if (!html.includes("assets/css/newsletter.css")) {
    html = html.replace(/(<link rel="stylesheet" href="\.\.\/integration\.css\?v=[^"]+">)/, `$1\n<link rel="stylesheet" href="../assets/css/newsletter.css?v=${assetVersion}">`);
  } else {
    html = html.replace(/(\.\.\/assets\/css\/newsletter\.css)\?v=[^"']+/g, `$1?v=${assetVersion}`);
  }
  if (page.key === "home") {
    const criticalCss = fs.readFileSync(path.join(root, "assets/css/home-critical.css"), "utf8");
    const criticalMarkup = `<!-- lux:home-critical:start -->\n<style data-lux-home-critical>${criticalCss}</style>\n<!-- lux:home-critical:end -->`;
    if (/<!-- lux:home-critical:start -->[\s\S]*?<!-- lux:home-critical:end -->/.test(html)) {
      html = html.replace(/<!-- lux:home-critical:start -->[\s\S]*?<!-- lux:home-critical:end -->/, criticalMarkup);
    } else {
      html = html.replace(/(?=<link rel="stylesheet" href="\.\.\/assets\/css\/tailwind-home\.css)/, `${criticalMarkup}\n`);
    }
    // Apply the final layout before painting instead of flashing the inline fallback.
    html = html.replace(/<link rel="stylesheet" href="(\.\.\/(?:integration\.css|assets\/css\/[^"\s]+\.css)\?v=[^"]+)" media="print" onload="[^"]*"><noscript><link[^>]*><\/noscript>/g,
      (_, href) => `<link rel="stylesheet" href="${href}">`);
  }
  html = html.replace(/<link rel="preload" href="\.\.\/assets\/fonts\/KingHwaOldSong-subset\.woff2" as="font" type="font\/woff2" crossorigin>\n?/g, "");
  if (/<!-- lux:fonts:start -->[\s\S]*?<!-- lux:fonts:end -->/.test(html)) {
    html = html.replace(/<!-- lux:fonts:start -->[\s\S]*?<!-- lux:fonts:end -->/, fontPreloads(page));
  } else {
    html = html.replace(/(?=<link rel="stylesheet")/, `${fontPreloads(page)}\n`);
  }
  html = html.replace(/<link\b(?=[^>]*\brel=["']preconnect["'])(?=[^>]*\bhref=["']https:\/\/fonts\.(?:googleapis|gstatic)\.com["'])[^>]*>\s*/gi, "");
  html = html.replace(/<link\b[^>]*\bhref=["']https:\/\/fonts\.googleapis\.com\/css2\?family=Material\+Symbols[^"']*["'][^>]*>\s*/gi, "");
  if (!/<link\b[^>]*\brel=["'](?:shortcut )?icon["']/i.test(html)) {
    html = html.replace(/<\/head>/i, '<link rel="icon" type="image/png" href="../assets/media/brand/luxureat-logo.png">\n</head>');
  }
  if (!/<link\b[^>]*\brel=["']ard["']/i.test(html)) {
    html = html.replace(/<\/head>/i, '<link rel="ard" href="https://luxureat.cn/.well-known/ard.json">\n</head>');
  }
  html = protectMaterialIconMarkup(html);
  html = addMobileImageSources(file, html, dimensions);
  html = addImageDimensions(html, dimensions);
  html = deferHeroVideos(html);
  html = html.replace(/(\.\.\/assets\/media\/[^"'\s,]+-(?:mobile|720)\.webp)(?:\?v=[^"'\s,]+)?/g, `$1?v=${assetVersion}`);
  return [file, html];
}

function loadAcademyData() {
  const context = {
    URL,
    location: { href: `file://${path.join(root, "en/blog.html")}` },
    document: { currentScript: { src: `file://${path.join(root, "assets/data/academy.js")}` } },
    window: { LUXUREAT_ARTICLE_DATA: { articles: {} } },
  };
  vm.createContext(context);
  for (const file of ["assets/data/academy.js", "assets/data/academy-columns.js"]) {
    vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
  }
  return context.window.LUXUREAT_ACADEMY_DATA;
}

function normalizeAcademyValue(value) {
  if (typeof value === "string") {
    if (value.includes("<")) return value.replace(/((?:src|poster)=["'])(?:file|https?):\/\/[^"'<>]*\/assets\/([^"']+)/g, '$1assets/$2');
    const marker = value.indexOf("/assets/");
    return marker < 0 ? value : value.slice(marker + 1);
  }
  if (Array.isArray(value)) return value.map(normalizeAcademyValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, normalizeAcademyValue(item)]));
  }
  return value;
}

function academyIndex(source) {
  const fields = ["slug", "title", "intro", "topic", "topicLabel", "image", "artClass", "wideCover"];
  const articles = Object.fromEntries(Object.entries(source.articles).map(([id, article]) => [id,
    Object.fromEntries(fields.filter((field) => article[field] != null).map((field) => {
      if (field !== "image") return [field, article[field]];
      const marker = article.image.indexOf("/assets/");
      return [field, marker < 0 ? article.image : article.image.slice(marker + 1)];
    })),
  ]));
  return `(() => {\n  const root = new URL("../../", document.currentScript?.src || location.href);\n  const data = ${JSON.stringify({ order: source.order, articles })};\n  Object.values(data.articles).forEach((article) => { if (article.image) article.image = new URL(article.image, root).href; });\n  window.LUXUREAT_ACADEMY_DATA = data;\n  const articleData = window.LUXUREAT_ARTICLE_DATA ||= { articles: {} };\n  Object.assign(articleData.articles, data.articles);\n})();\n`;
}

function academyArticleChunk(id, article) {
  return `(() => {\n  const root = new URL("../../../", document.currentScript?.src || location.href);\n  const revive = (value) => {\n    if (typeof value === "string" && value.startsWith("assets/")) return new URL(value, root).href;\n    if (typeof value === "string" && value.includes("<")) return value.replace(/((?:src|poster)=["'])(assets\\/[^"']+)/g, (_tag, attribute, asset) => attribute + new URL(asset, root).href);\n    if (Array.isArray(value)) return value.map(revive);\n    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, revive(item)]));\n    return value;\n  };\n  const data = window.LUXUREAT_ARTICLE_DATA ||= { articles: {} };\n  data.articles[${JSON.stringify(id)}] = revive(${JSON.stringify(normalizeAcademyValue(article))});\n})();\n`;
}

function performanceIssues(file, html) {
  const issues = [];
  for (const match of html.matchAll(/<script\b(?![^>]*\bsrc=)(?![^>]*\btype=["']application\/(?:json|ld\+json)["'])[^>]*>/gi)) {
    issues.push(`${file}: executable inline script ${match[0]}`);
  }
  for (const match of html.matchAll(/<script\b[^>]*\bsrc=["'][^"']+["'][^>]*>/gi)) {
    if (!/\b(?:defer|async)(?:\s|=|>)/i.test(match[0]) && !/\btype=["']module["']/i.test(match[0])) {
      issues.push(`${file}: blocking script ${match[0]}`);
    }
  }
  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    if (!/\bloading=["'](?:lazy|eager)["']/i.test(match[0]) && !/\bfetchpriority=["']high["']/i.test(match[0])) {
      issues.push(`${file}: image has no explicit loading policy ${match[0]}`);
    }
  }
  const legacyRootRoutes = /^(?:\.\.\/)+(?:index|caviar|contact|gifting|journal|news|products|product-imperial-beluga|rituals)\.html(?:[?#].*)?$/i;
  for (const match of html.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>/gi)) {
    if (legacyRootRoutes.test(match[1])) {
      issues.push(`${file}: internal link uses a legacy redirect ${match[1]}`);
    }
  }
  return issues;
}

const changed = [];
const performanceFailures = [];
const imageDimensions = await buildImageDimensions();
const academyData = loadAcademyData();
const academyIndexFile = path.join(root, "assets/data/academy-index.js");
const academyIndexOutput = academyIndex(academyData);
if (!fs.existsSync(academyIndexFile) || fs.readFileSync(academyIndexFile, "utf8") !== academyIndexOutput) {
  changed.push(path.relative(root, academyIndexFile));
  if (!check) fs.writeFileSync(academyIndexFile, academyIndexOutput);
}
for (const [id, article] of Object.entries(academyData.articles)) {
  const file = path.join(root, "assets/data/academy-articles", `${id}.js`);
  const output = academyArticleChunk(id, article);
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === output) continue;
  changed.push(path.relative(root, file));
  if (!check) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, output);
  }
}
for (const page of pages) {
  const [file, output] = render(page, imageDimensions);
  performanceFailures.push(...performanceIssues(page.file, output));
  const input = fs.readFileSync(file, "utf8");
  if (input === output) continue;
  changed.push(path.relative(root, file));
  if (!check) fs.writeFileSync(file, output);
}
for (const [lang, output] of Object.entries(searchIndexes(root, pages, academyData))) {
  const file = path.join(root, `assets/data/search-index-${lang}.json`);
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === output) continue;
  changed.push(path.relative(root, file));
  if (!check) fs.writeFileSync(file, output);
}

if (performanceFailures.length) {
  throw new Error(`Performance guardrails failed:\n${performanceFailures.join("\n")}`);
}

if (check && changed.length) {
  throw new Error(`Run npm run site:sync for: ${changed.join(", ")}`);
}
console.log(changed.length ? `Synchronized ${changed.length} pages.` : "Site pages are synchronized.");
