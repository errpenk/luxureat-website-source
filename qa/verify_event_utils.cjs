const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const original = {URL, window: {}, document: {currentScript: {src: 'https://example.test/assets/data/events.js'}}};
const current = {window: {}};
vm.runInNewContext(fs.readFileSync('assets/data/events.js', 'utf8'), original);
vm.runInNewContext(fs.readFileSync('assets/js/event-utils.js', 'utf8'), current);
const events = original.window.LUXUREAT_EVENT_DATA.events;
for (const date of ['2026-05-01', '2026-05-20', '2026-09-04', '2026-12-07']) {
  for (const fn of ['getHomeEvents', 'groupBrandEvents']) assert.equal(JSON.stringify(original.window.LUXUREAT_EVENT_UTILS[fn](events, date)), JSON.stringify(current.window.LUXUREAT_EVENT_UTILS[fn](events, date)));
  for (const event of events) assert.equal(original.window.LUXUREAT_EVENT_UTILS.getEventStatus(event, date), current.window.LUXUREAT_EVENT_UTILS.getEventStatus(event, date));
}
assert(!fs.readFileSync('assets/js/event-utils.js', 'utf8').includes('LUXUREAT_EVENT_DATA'));
console.log('PASS separated event utilities preserve status/group/order behavior and contain no event records.');
