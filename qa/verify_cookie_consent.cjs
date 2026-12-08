const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('theme/assets/js/core.js', 'utf8');
const code = source.slice(source.indexOf('const luxCookieConsentKey ='), source.indexOf('let luxAnalyticsLoaded ='));
const lifetime = 180 * 24 * 60 * 60 * 1000;
function browser({local = null, cookie = '', disabled = false, now = 1000000000} = {}) {
  const state = {local, cookie, now, writes: []};
  const document = {documentElement: {dataset: {}}};
  Object.defineProperty(document, 'cookie', {get: () => state.cookie, set: value => {state.writes.push(value); state.cookie = value.split(';')[0];}});
  const c = {Set, JSON, Number, encodeURIComponent, decodeURIComponent, Date: {now: () => state.now}, document, location: {protocol: 'https:'}, localStorage: {
    getItem: () => {if (disabled) throw Error('Disabled'); return state.local;},
    setItem: (key, value) => {if (disabled) throw Error('Disabled'); state.local = value;},
  }};
  vm.createContext(c); vm.runInContext(code + '\nglobalThis.get = luxGetCookieConsent; globalThis.set = luxSetCookieConsent;', c);
  return {state, c};
}
for (const choice of ['analytics', 'necessary']) {
  const {state, c} = browser();
  assert.equal(c.get(), null); c.set(choice);
  const expires = JSON.parse(state.local).expires;
  assert.equal(expires, state.now + lifetime);
  assert.match(state.writes.at(-1), /Max-Age=15552000; Path=\/; SameSite=Lax; Secure/);
  state.now = expires - 1; assert.equal(c.get(), choice);
  assert.equal(JSON.parse(state.local).expires, expires, 'Reading does not extend the consent lifetime');
  assert.equal(browser({local: state.local, cookie: state.cookie, now: state.now}).c.get(), choice, 'Choice survives a new page session');
  state.now = expires; assert.equal(c.get(), null);
}
const fallback = browser({disabled: true}); fallback.c.set('necessary'); assert.equal(fallback.c.get(), 'necessary');
const corrupt = browser({local: '{bad', cookie: 'other=1;luxureat_cookie_consent=necessary'}); assert.equal(corrupt.c.get(), 'necessary');
for (const legacy of ['analytics', 'necessary']) {const {state, c} = browser({local: legacy}); assert.equal(c.get(), legacy); assert.equal(JSON.parse(state.local).expires, state.now + lifetime);}
assert.equal(browser({local: JSON.stringify({value: 'analytics', expires: 'forever'})}).c.get(), null);
assert.equal(browser({local: '%broken'}).c.get(), null);
console.log('PASS both consent choices, 180-day expiry, new session, cookie fallback, legacy migration and malformed storage.');
