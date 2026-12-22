const fs=require('node:fs');const vm=require('node:vm');const assert=require('node:assert/strict');
const source=fs.readFileSync('theme/assets/js/event-utils.js','utf8');const c={window:{}};vm.runInNewContext(source,c);const u=c.window.LUXUREAT_EVENT_UTILS;
const events=[{id:'past',startDate:'2026-03-01',endDate:'2026-03-02'},{id:'current',startDate:'2026-05-01',endDate:'2026-05-03'},{id:'upcoming',startDate:'2026-09-01',endDate:'2026-09-02'}];
assert.equal(u.getEventStatus(events[0],'2026-05-02'),'past');assert.equal(u.getEventStatus(events[1],'2026-05-03'),'current');assert.equal(u.getEventStatus(events[1],'2026-05-04'),'past');assert.equal(u.getEventStatus(events[2],'2026-05-02'),'upcoming');
assert.equal(JSON.stringify(u.getHomeEvents(events,'2026-05-02').map(x=>x.id)),JSON.stringify(['current','upcoming']));
assert.equal(JSON.stringify(u.groupBrandEvents(events,'2026-05-02').active.map(x=>x.id)),JSON.stringify(['upcoming','current']));assert.equal(u.groupBrandEvents(events,'2026-05-02').past[0].id,'past');
assert.equal(u.getBeijingToday(new Date('2026-05-01T16:30:00Z')),'2026-05-02');assert(!source.includes('LUXUREAT_EVENT_DATA'));
console.log('PASS native event dates, inclusive end boundary, home/archive ordering and Beijing time without bundled event records.');

const stripSource = fs.readFileSync('theme/assets/js/events.js', 'utf8');
const renderStrip = stripSource.slice(stripSource.indexOf("  const strip ="), stripSource.indexOf('  if (!events.length)'));
for (const nativeHtml of ['<img src="cover-768.webp" srcset="cover-300.webp 300w, cover-768.webp 768w" sizes="auto, 100vw">', '']) {
  const strip = {querySelector:()=>null,dispatchEvent() {}};
  const context = {document: {querySelector: () => strip}, allEvents: [{id:'test',startDate:'2026-10-01',cardImageHtml:nativeHtml,image:'fallback.webp',en:{title:'Current native title'}}], lang:'en', newsIndexHref:'/en/brand/', Event:class {}, escapeHtml:s=>String(s)};
  vm.runInNewContext(renderStrip,context);
  assert.ok(strip.innerHTML.includes('Current native title'));
  if (nativeHtml) {
    assert.ok(strip.innerHTML.includes('cover-300.webp 300w, cover-768.webp 768w'));
    assert.ok(strip.innerHTML.includes('sizes="auto, (max-width: 600px) 240px, 300px"'));
    assert.ok(!strip.innerHTML.includes('fallback.webp'));
  } else assert.ok(strip.innerHTML.includes('fallback.webp'));
}
const rendered = {innerHTML:'Keep native first response',querySelector:()=>({})};
vm.runInNewContext(renderStrip,{document:{querySelector:()=>rendered}});
assert.equal(rendered.innerHTML,'Keep native first response','Later event loading must preserve server-rendered cards and their marquee');
console.log('PASS homepage event responsive candidates, actual card sizing and missing-image fallback.');

const featured = {};
const cards = {querySelector: () => ({}), after(node) { this.next = node; }};
featured.nextElementSibling = cards;
const upcoming = {id:'sample',displayPoster:'poster.jpg',displayPosterSrcset:'poster-small.jpg 767w, poster.jpg 1280w',startDate:'2099-01-01',endDate:'2099-01-05',en:{title:'Fixture',detail:'Read'}};
vm.runInNewContext(stripSource, {
  window: {LUXUREAT_EVENT_UTILS:u,LUXUREAT_EVENT_DATA:{events:[upcoming]},LUXUREAT_SHARED:{eventAtlasHtml:'Retired atlas'}},
  location: {protocol:'https:',pathname:'/en/',hash:''},
  document: {documentElement:{lang:'en'},querySelector:selector=>selector==='[data-latest-event]'?featured:cards}
});
assert.equal(cards.next, featured);
assert.ok(featured.innerHTML.includes('srcset="poster-small.jpg 767w, poster.jpg 1280w" sizes="auto,'));
assert.ok(featured.innerHTML.includes('src="poster.jpg"'));
assert.match(featured.innerHTML, /href="\/en\/brand\/#event-sample"/);
assert.doesNotMatch(featured.innerHTML, /lux-meet-map|Retired atlas/);
console.log('PASS featured exhibition follows the native strip without the retired map banner.');
