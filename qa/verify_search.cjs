const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const root = path.resolve(__dirname, "..");
const academySource = fs.readFileSync(path.join(root, "assets/data/academy-index.js"), "utf8");
const slugs = JSON.parse(academySource.match(/"order":(\[[^\]]+\])/)[1]);
assert.match(fs.readFileSync(path.join(root, "assets/js/search.js"), "utf8"), /sortDate: published \|\| item\.date/, "search must use the published time");
assert.match(fs.readFileSync(path.join(root, "assets/js/search.js"), "utf8"), /const published = slug \? dates\[/, "non-blog results must not interrupt search rendering");
assert.match(fs.readFileSync(path.join(root, "assets/js/search.js"), "utf8"), /pageSize: 10, adjustable: false/, "search must show at most ten results per page");
assert.match(fs.readFileSync(path.join(root, "assets/js/academy.js"), "utf8"), /\.sort\(\(a, b\) => \(b\.date \|\| ""\)\.localeCompare\(a\.date \|\| ""\)\)/, "blog articles must sort newest first");
assert.match(fs.readFileSync(path.join(root, "scripts/build-luxureat-theme.mjs"), "utf8"), /get_the_date\('Y-m-d H:i:s', \$post\)/, "WordPress must provide the full published time");
for (const lang of ["zh", "en"]) {
  const directory = path.join(root, lang);
  const items = JSON.parse(fs.readFileSync(path.join(root, `assets/data/search-index-${lang}.json`), "utf8"));
  for (const file of fs.readdirSync(directory).filter((name) => name.endsWith(".html"))) {
    const html = fs.readFileSync(path.join(directory, file), "utf8");
    assert.match(html, /data-global-search-open[^>]*aria-label=/, `${lang}/${file}: search button missing`);
    assert.match(html, /assets\/js\/search\.js\?v=/, `${lang}/${file}: search script missing`);
    assert(items.some((item) => item.href === file), `${lang}/${file}: page missing from search index`);
  }
  const blogs = items.filter((item) => item.type === "blog");
  assert.equal(blogs.length, slugs.length, `${lang}: knowledge blog count differs`);
  for (const slug of slugs) {
    const article = blogs.find((item) => item.href === `blog.html?article=${slug}`);
    assert(article && article.text.length > 100, `${lang}: blog body missing: ${slug}`);
    assert(!article.text.startsWith(`${slug} ${lang} `), `${lang}: technical slug leaked into the search excerpt`);
  }
  assert(items.some((item) => item.type === "product" && item.href.startsWith("product.html?product=")), `${lang}: products missing`);
  assert(items.some((item) => item.type === "news" && /^20\d{2}-\d{2}-\d{2}$/.test(item.date)), `${lang}: publication dates missing`);
  for (const item of items) {
    assert(item.title && item.text, `${lang}: empty search record`);
    assert(fs.existsSync(path.join(directory, item.href.split(/[?#]/)[0])), `${lang}: invalid result link ${item.href}`);
  }
}
console.log("Global search: bilingual pages, complete blog bodies, detail links, and dates verified.");
