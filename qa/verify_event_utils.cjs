const fs=require('node:fs');const vm=require('node:vm');const assert=require('node:assert/strict');
const source=fs.readFileSync('theme/assets/js/event-utils.js','utf8');const c={window:{}};vm.runInNewContext(source,c);const u=c.window.LUXUREAT_EVENT_UTILS;
const events=[{id:'past',startDate:'2026-03-01',endDate:'2026-03-02'},{id:'current',startDate:'2026-05-01',endDate:'2026-05-03'},{id:'upcoming',startDate:'2026-09-01',endDate:'2026-09-02'}];
assert.equal(u.getEventStatus(events[0],'2026-05-02'),'past');assert.equal(u.getEventStatus(events[1],'2026-05-03'),'current');assert.equal(u.getEventStatus(events[1],'2026-05-04'),'past');assert.equal(u.getEventStatus(events[2],'2026-05-02'),'upcoming');
assert.equal(JSON.stringify(u.getHomeEvents(events,'2026-05-02').map(x=>x.id)),JSON.stringify(['current','upcoming']));
assert.equal(JSON.stringify(u.groupBrandEvents(events,'2026-05-02').active.map(x=>x.id)),JSON.stringify(['upcoming','current']));assert.equal(u.groupBrandEvents(events,'2026-05-02').past[0].id,'past');
assert.equal(u.getBeijingToday(new Date('2026-05-01T16:30:00Z')),'2026-05-02');assert(!source.includes('LUXUREAT_EVENT_DATA'));
console.log('PASS native event dates, inclusive end boundary, home/archive ordering and Beijing time without bundled event records.');

const script = fs.readFileSync('theme/assets/js/events.js', 'utf8');
const slides = Array.from({length: 2}, () => ({ setAttribute() {} }));
const thumbnails = slides.map(() => ({ classList: {toggle() {}}, setAttribute() {} }));
const track = {children: slides, style: {}};
const counter = {};
const handlers = {};
const carousel = {
  querySelector: key => key.endsWith('track') ? track : counter,
  querySelectorAll: () => thumbnails,
  addEventListener: (key, fn) => { handlers[key] = fn; }
};
vm.runInNewContext(script, {
  document: {querySelector: () => carousel, addEventListener() {}},
  matchMedia: () => ({matches:true}), clearInterval() {}
});
assert.equal(counter.textContent, 1);
assert.equal(slides[1].inert, true);
handlers.click({target:{closest: key => key.includes('step') ? {dataset:{eventCarouselStep:'1'}} : null}});
assert.equal(counter.textContent, 2);
assert.equal(slides[1].inert, false);
assert.equal(thumbnails[1].tabIndex, 0);
handlers.click({target:{closest: () => ({dataset:{eventCarouselIndex:'0'}})}});
assert.equal(counter.textContent, 1);
console.log('PASS native exhibition carousel navigation and focus without fetching event records.');
