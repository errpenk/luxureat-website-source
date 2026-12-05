const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "luxureat-seo-"));
const sitemapFile = path.join(temporary, "sitemap.xml");

try {
  execFileSync(process.execPath, [path.join(root, "tools/generate-sitemap.mjs"), sitemapFile]);
  const sitemap = fs.readFileSync(sitemapFile, "utf8");
  assert.equal((sitemap.match(/<url>/g) || []).length, 376, "sitemap must contain every public bilingual page and detail route");
  assert.doesNotMatch(sitemap, /\/bag\//, "shopping bags must not be indexed");
  assert.doesNotMatch(sitemap, /hreflang="x-default"/, "sitemap language alternates must match the live Chinese and English pairs");
  for (const route of [
    "/blog/caviar-after-opening/",
    "/blog/caviar-nutrition/",
    "/en/blog/caviar-nutrition/",
    "/blog/caviar-omega-3/",
    "/en/blog/caviar-omega-3/",
    "/blog/dictionary-spaghetti-history/",
    "/blog/sevruga-caviar/",
    "/en/blog/dictionary-spaghetti-history/",
    "/product/white-truffle-oil-60ml/",
    "/recipe/truffle-eggs/",
    "/news/cicc-member-luxureat-2025/",
    "/news/fuyuan-sturgeon-caviar-origin/",
    "/en/news/fuyuan-sturgeon-caviar-origin/",
    "/news/tincaviar-original-tins/",
    "/en/news/tincaviar-original-tins/",
    "/news/thai-durian-white-truffle/",
    "/en/news/thai-durian-white-truffle/",
    "/news/sial-paris-2026-preview/",
    "/en/news/sial-paris-2026-preview/",
    "/news/sial-paris-2026-lazio-global/",
    "/en/news/sial-paris-2026-lazio-global/",
    "/news/fhc-shanghai-2026-breakfast/",
    "/en/news/fhc-shanghai-2026-breakfast/",
    "/news/fhc-shanghai-2026-pancakes/",
    "/en/news/fhc-shanghai-2026-pancakes/",
    "/news/fhc-shanghai-2026-new-products/",
    "/en/news/fhc-shanghai-2026-new-products/",
    "/blog/tartare/",
    "/en/blog/tartare/",
    "/blog/luxureat-seafood-tartare-professional-table/",
    "/en/blog/luxureat-seafood-tartare-professional-table/",
    "/blog/ugolini-luxureat-tartare-presentation/",
    "/en/blog/ugolini-luxureat-tartare-presentation/",
    "/gallery/",
    "/en/gallery/",
  ]) {
    assert.ok(sitemap.includes(`<loc>https://luxureat.cn${route}</loc>`), `sitemap is missing ${route}`);
  }
  assert.doesNotMatch(sitemap, /\/(?:en\/)?events\//, "removed standalone event layouts must not remain in the sitemap");
  for (const language of ["zh-CN", "en"]) {
    assert.equal((sitemap.match(new RegExp(`hreflang="${language}"`, "g")) || []).length, 376, `${language} alternates are incomplete`);
  }

  const robots = read("robots.txt");
  assert.match(robots, /^User-agent: \*$/m);
  assert.equal((robots.match(/^User-agent: \*$/gm) || []).length, 1, "wildcard crawler group must be unique for Baidu compatibility");
  assert.doesNotMatch(robots, /^Allow: \/$/m, "default crawl access does not need a redundant Allow rule");
  assert.match(robots, /Allow: \/wp-admin\/admin-ajax\.php/);
  assert.doesNotMatch(robots, /Disallow: \/(?:en\/)?(?:bag|cart|checkout|my-account)\//, "obsolete commerce paths do not need dedicated crawler directives");
  assert.match(robots, /Sitemap: https:\/\/luxureat\.cn\/sitemap\.xml/);
  assert.doesNotMatch(robots, /^Agentmap:/m, "robots.txt must contain only standard crawler directives");
  assert.doesNotMatch(robots, /Disallow: \/assets\//, "search engines need access to render assets");

  const llms = read("llms.txt");
  assert.match(llms, /^# LuxurEat China（露意膳）— Italian Food Imports in China$/m);
  assert.match(llms, /^> .+/m);
  assert.match(llms, /^## Chinese$/m);
  assert.match(llms, /^## English$/m);
  assert.match(llms, /\[Products\]\(https:\/\/luxureat\.cn\/en\/product\/\)/);
  assert.doesNotMatch(llms, /^(?!- \[[^\]]+\]\(https:\/\/luxureat\.cn\/)[^\n]*https:\/\/luxureat\.cn\//m, "site links must use llms.txt Markdown list format");

  assert.equal(fs.existsSync(path.join(root, "zh/bag.html")), false, "Chinese bag page remains");
  assert.equal(fs.existsSync(path.join(root, "en/bag.html")), false, "English bag page remains");
  for (const language of ["zh", "en"]) {
    for (const name of fs.readdirSync(path.join(root, language)).filter((file) => file.endsWith(".html"))) {
      const html = read(`${language}/${name}`);
      assert.equal((html.match(/<title>/g) || []).length, 1, `${language}/${name} needs one title`);
      assert.equal((html.match(/<meta name="description"/g) || []).length, 1, `${language}/${name} needs one description`);
      for (const image of html.match(/<img\b[^>]*>/gi) || []) assert.match(image, /\salt=/i, `${language}/${name} has an image without alt`);
      const visibleText = (html.split(/<body\b[^>]*>/i)[1] || "")
        .split("</body>")[0]
        .replace(/<[^>]+>/g, " ");
      assert.doesNotMatch(visibleText, /\bmaison\b/i, `${language}/${name} still exposes Maison to visitors or search engines`);
    }
  }
  assert.match(read("zh/index.html"), /<title>LuxurEat（露意膳） \| 意大利高端美食与品牌合作<\/title>/);
  assert.match(read("en/index.html"), /<title>LuxurEat Group/);
  assert.ok(!fs.existsSync(path.join(root, "tools/generate-static-seo.mjs")), "obsolete duplicate SEO generator remains");
  assert.ok(!fs.existsSync(path.join(root, ".github/workflows/preserve-static-seo.yml")), "obsolete duplicate SEO workflow remains");
  assert.ok(!fs.existsSync(path.join(root, ".github/workflows/preserve-search-url-guard.yml")), "obsolete guard injection workflow remains");
  assert.ok(!fs.existsSync(path.join(root, ".github/workflows/publish-google-verification.yml")), "obsolete search metadata injection workflow remains");
  assert.ok(!fs.existsSync(path.join(root, "wordpress-snippets/search-url-guard.php.fragment")), "obsolete detached URL guard remains");
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}

console.log("SEO, hreflang, sitemap and robots checks passed.");
