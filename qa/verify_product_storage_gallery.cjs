const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const runtime = fs.readFileSync('assets/js/core.js', 'utf8');
let click;
const images = [0, 1, 2, 3, 4].map((index) => ({
  dataset: { storageImage: String(index) },
  classList: { toggle(name, active) { this.active = active; } },
}));
const buttons = [0, 1, 2, 3, 4].map((index) => ({
  dataset: { storageIndex: String(index) },
  setAttribute(name, value) { this.pressed = value; },
  closest: () => gallery,
}));
const gallery = { querySelectorAll: (selector) => selector === '[data-storage-image]' ? images : buttons };
vm.runInNewContext(runtime.slice(runtime.indexOf('document.addEventListener("click"'), runtime.indexOf('const luxIsMobile')), {
  document: { addEventListener(type, listener) { if (type === "click") click = listener; } },
});
for (const selected of [2, 0, 4, 3, 1]) {
  click({ target: { closest: () => buttons[selected] } });
  images.forEach((image, index) => assert.equal(image.classList.active, index === selected));
  buttons.forEach((button, index) => assert.equal(button.pressed, String(index === selected)));
}
click({ target: { closest: () => null } });
const css = fs.readFileSync('integration.css', 'utf8');
assert.match(css, /@media \(min-width: 721px\)\s*{\s*\.lux-product-storage-gallery > picture:not\(\.is-active\) { display: none; }/);
assert.match(css, /\.lux-product-storage-thumbs button img { aspect-ratio: 1; }/);
assert.match(css, /\.lux-product-storage-thumbs button \{ display: block; min-width: 0; padding: 0; border: 2px solid transparent; border-radius: 0; background: transparent; cursor: pointer; line-height: 0; \}/);
assert.match(css, /\.lux-product-storage-thumbs button\[aria-pressed="true"\] { border-color: #005b50; }/);
for (const lang of ['zh', 'en']) {
  const directory = `.deploy/luxureat-static/pages/${lang}/product`;
  const pages = fs.readdirSync(directory);
  assert.equal(pages.length, 60);
  for (const page of pages) {
    const html = fs.readFileSync(`${directory}/${page}`, 'utf8');
    const expected = page === 'tincaviar-packaging.php' ? 0 : 4;
    assert.equal((html.match(/data-storage-image=/g) || []).length, expected, page);
    assert.equal((html.match(/data-storage-index=/g) || []).length, expected, page);
    assert.equal((html.match(/aria-pressed="true"/g) || []).length, expected ? 1 : 0, page);
  }
}
assert.match(css, /\.lux-product-storage-gallery\.is-caviar > picture:nth-of-type\(-n \+ 3\) \{ aspect-ratio: 1076 \/ 1088; \}/, 'Only the first three mobile caviar photos use the third original frame');
assert.match(css, /\.lux-product-storage-gallery\.is-caviar > picture:not\(\.is-active\) \{ display: none; \}/, 'Mobile caviar galleries show the selected photo');
assert.match(css, /\.lux-product-storage-gallery\.is-caviar \.lux-product-storage-thumbs \{ display: grid; \}/, 'Mobile caviar galleries retain all thumbnails');
assert.match(css, /\.lux-product-storage-gallery img \{[^}]*aspect-ratio: 16 \/ 9;/);
assert.match(css, /html\[lang\^="zh"\] \.lux-nav a \{ font-family: var\(--lux-page-heading\)/, 'Navigation must reuse page subsets');
for (const lang of ['zh', 'en']) {
  const directory = `.deploy/luxureat-static/pages/${lang}/product`;
  for (const page of fs.readdirSync(directory)) {
    const html = fs.readFileSync(`${directory}/${page}`, 'utf8');
    if (!html.includes('lux-product-seo-page is-caviar')) continue;
    assert.equal((html.match(/caviar-story-0[1-4]-thumb\.webp/g) || []).length, 4, page);
    assert.equal((html.match(/caviar-story-0[1-4]-mobile\.webp/g) || []).length, 4, page);
    assert.ok(html.includes('-cover.webp'), page);
    if (lang === 'zh') {
      assert.ok(html.includes('KingHwaOldSong-caviar-detail.woff2'), page);
      assert.ok(html.includes('LuxurEatZhiSong-caviar-detail.woff2'), page);
      assert.doesNotMatch(html, /(?:OldSong|ZhiSong)-(?:site|labels-critical)\.woff2/, page);
    }
  }
}
console.log('Storage gallery switching, uniform caviar height and reduced delivery verified across 120 bilingual pages.');
