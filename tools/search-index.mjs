import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘" };
const clean = (value) => String(value)
  .replace(/<\/(?:p|div|h[1-6]|li|tr|section)>/gi, " ")
  .replace(/<[^>]*>/g, " ")
  .replace(/&(#(?:x[0-9a-f]+|\d+)|[a-z]+);/gi, (match, name) => {
    if (name[0] === "#") return String.fromCodePoint(Number.parseInt(name.slice(name[1] === "x" ? 2 : 1), name[1] === "x" ? 16 : 10));
    return entities[name.toLowerCase()] ?? match;
  })
  .replace(/\s+/g, " ").trim();

const content = (value) => {
  if (typeof value === "string") return /^(?:https?:|file:|assets\/|\.\.\/)/.test(value) || /\.(?:webp|png|jpe?g|svg|mp4)(?:\?|$)/i.test(value) ? "" : clean(value);
  if (Array.isArray(value)) return value.map((item) => content(item)).filter(Boolean).join(" ");
  if (!value || typeof value !== "object") return "";
  return Object.entries(value).filter(([name]) => !/^(?:id|slug|lang|type|topic|productCategory|artClass|category|categories|typeKey|sku|meta|eyebrow|title|archive|showcaseLayout|image|images|src|poster|media|sectionMedia|gallery|related|relatedSlugs|videoIds|extraVideos|showcaseVideoIds|showcaseVideoRatios|cardImage|thumb|url|href|zhHref|enHref)$/i.test(name))
    .map(([, item]) => content(item)).filter(Boolean).join(" ");
};

const runData = (root, file) => {
  const context = { URL, location: { href: `file://${path.join(root, "zh/index.html")}` }, document: { currentScript: { src: `file://${path.join(root, file)}` } }, window: {} };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
  return context.window;
};

const pageContent = (html) => clean(html
  .replace(/<head\b[^>]*>[\s\S]*?<\/head>/i, "")
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
  .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, "")
  .replace(/<header class="lux-header"[\s\S]*?<\/header>/i, "")
  .replace(/<section class="lux-newsletter"[\s\S]*?<\/section>/gi, "")
  .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, ""));

export function searchIndexes(root, pages, academyData) {
  const journal = runData(root, "assets/data/journal.js").LUXUREAT_ARTICLE_DATA.articles;
  const products = runData(root, "assets/data/products.js").LUXUREAT_PRODUCT_DATA.products;
  const news = runData(root, "assets/data/brand-news.js").LUXUREAT_BRAND_NEWS;
  const events = runData(root, "assets/data/events.js").LUXUREAT_EVENT_DATA.events;
  const gallery = runData(root, "assets/data/gallery.js").LUXUREAT_GALLERY_DATA;
  return Object.fromEntries(["zh", "en"].map((lang) => {
    const items = [];
    const add = (type, title, href, date, text) => items.push({ type, title: clean(title), href, date: date || "", text: clean(text) || clean(title) });
    for (const page of pages.filter((item) => item.lang === lang && item.indexable !== false)) {
      add("page", page.seo.title.replace(/\s*\|.*$/, ""), `${page.slug}.html`, "", `${page.seo.description} ${pageContent(fs.readFileSync(path.join(root, page.file), "utf8"))}`);
    }
    for (const slug of academyData.order) {
      const article = academyData.articles[`${lang}-academy-${slug}`];
      if (article) add("blog", article.title, `blog.html?article=${encodeURIComponent(slug)}`, article.meta?.match(/20\d{2}(?:[-年]\d{1,2})?/)?.[0]?.replace("年", "-") || "", content(article));
    }
    for (const [id, article] of Object.entries(journal).filter(([id]) => id.startsWith(`${lang}-`))) {
      const recipe = article.type === "recipe";
      const href = recipe ? `recipe.html?recipe=${encodeURIComponent(id.replace(`${lang}-recipe-`, ""))}` : `about-us.html#reader-${id}`;
      add(recipe ? "recipe" : "article", article.title, href, article.meta?.match(/20\d{2}(?:[-年]\d{1,2})?/)?.[0]?.replace("年", "-") || "", content(article));
    }
    for (const [id, product] of Object.entries(products).filter(([id]) => id.startsWith(`${lang}-`))) {
      add("product", product.title, `product.html?product=${encodeURIComponent(product.id)}`, "", content(product));
    }
    for (const article of news) {
      const localized = article[lang];
      if (localized) add("news", localized.title, `brand.html#news-${encodeURIComponent(article.id)}`, article.date, content(localized));
    }
    for (const event of events) {
      const localized = event[lang];
      if (localized) add("event", localized.title || localized.name || event.id, `brand.html#event-${encodeURIComponent(event.id)}`, "", content(localized));
    }
    for (const item of gallery) {
      if (item[lang]?.title) add("gallery", item[lang].title, "gallery.html", "", content(item[lang]));
    }
    return [lang, `${JSON.stringify(items)}\n`];
  }));
}
