const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/products.js', 'utf8');
const code = source.slice(source.indexOf('function luxCenterProductGallery'), source.indexOf('function initLuxProductDetails'));
function layout({galleryHeight = 324, imageHeight = 116.2734375, viewport = 682, offset = 0, desktop = true, missing = false} = {}) {
  const values = {};
  const image = {getBoundingClientRect: () => ({height: imageHeight})};
  const hero = {};
  const gallery = {parentElement: hero, querySelector: () => missing ? null : image, getBoundingClientRect: () => ({height: galleryHeight}), style: {setProperty: (name, value) => {values[name] = parseFloat(value);}}};
  const body = {clientHeight: viewport, offsetTop: offset, closest: () => ({}), querySelector: () => gallery};
  vm.runInNewContext(code + '\nluxCenterProductGallery(body);', {body, matchMedia: () => ({matches: desktop}), getComputedStyle: (element, pseudo) => pseudo ? {height: '66px'} : {paddingTop: '76.8px'}});
  return values;
}
for (const [galleryHeight, imageHeight] of [[324, 116.2734375], [434.9375, 434.9375], [520, 520]]) {
  for (const viewport of [682, 900]) {
    const values = layout({galleryHeight, imageHeight, viewport});
    assert.equal(values['--lux-gallery-top'] + galleryHeight / 2, (viewport + 66) / 2, 'The image/thumbnail group centers in the visible reader below its fixed header');
    assert.equal(values['--lux-gallery-start'] + 76.8, values['--lux-gallery-top'], 'Opening the reader starts at the same centered position as sticky scrolling');
    assert.equal(values['--lux-gallery-overhang'], (galleryHeight - imageHeight) / 2, 'The image edge, not the taller thumbnail column, defines the contact stop');
  }
}
assert.equal(layout({viewport: 734, offset: 66})['--lux-gallery-top'], (734 - 324) / 2, 'A header outside the scroll viewport is not subtracted twice');
assert.equal(layout({viewport: 400, galleryHeight: 450, imageHeight: 450})['--lux-gallery-top'], 78, 'An oversized group remains reachable below the fixed controls');
for (const options of [{desktop: false}, {viewport: 0}, {missing: true}]) assert.deepEqual(layout(options), {}, 'Mobile, hidden and empty readers do not receive desktop positioning');
console.log('PASS product gallery viewport centering, initial position, portrait/landscape contact boundary, resizing and mobile/hidden states.');
