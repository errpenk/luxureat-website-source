const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = file => fs.readFileSync('theme/assets/js/' + file + '.js', 'utf8');
const inline = read('entry-prefetch');
const core = read('core');
const academy = read('academy');
const base = 'https://example.test/wp-json/luxureat/v1/';

function setup(kind, {hash = '', connection = {}, host = base, lang = 'zh', respond} = {}) {
  const source = kind === 'news' ? 'sample' : lang + (kind === 'blog' ? '-academy-' : '-recipe-') + 'sample';
  const url = host + 'content/' + kind + '/' + lang + '/' + source;
  const index = kind === 'blog' ? host + 'academy/' + lang : '';
  const requests = [];
  let now = 0;
  const context = vm.createContext({
    window: {LUXUREAT_WP_CONTENT: base + 'content/', LUXUREAT_ACADEMY_URL: index},
    navigator: {connection}, location: {origin: 'https://example.test', hash},
    Date: {now: () => now}, setTimeout() {}, luxSaveData: false,
    fetch: async (href, {cache}) => {
      requests.push([href, cache]);
      if (respond) return respond(href, requests.length);
      const data = href === index ? {order: ['sample'], articles: {[source]: {slug: 'sample'}}}
        : {kind, lang, source, cmsHtml: '<p>Current</p>'};
      return {ok: true, status: 200, json: async () => data};
    },
    academyArticleLoading: new Map(), applyAcademyCms() {}, warmAcademyImages() {},
    loadAcademyReader: async () => true,
  });
  vm.runInContext(inline.replace('__LUXUREAT_ENTRY__', JSON.stringify({kind, source, lang, url, index})), context);
  const initial = requests.slice();
  vm.runInContext(core.slice(core.indexOf('const luxContentPrefetch ='), core.indexOf('const luxFirstVisitDialog =')), context);
  assert.equal(context.window.luxEntryPrefetch, undefined);
  vm.runInContext(academy.slice(academy.indexOf('let academyIndexRequest;'), academy.indexOf('window.luxLoadAcademyArticle =')) +
    '\nglobalThis.open = loadAcademyArticle;', context);
  return {initial, requests, source, url, index, context, expire: () => { now = 30001; },
    body: () => context.window.luxFetchContent(url, {cache: 'no-store'})};
}

(async () => {
  const blog = setup('blog', {lang: 'en'});
  assert.deepEqual(blog.initial, [[blog.url, 'no-store'], [blog.index, 'no-cache']]);
  assert.equal(await blog.context.open(blog.source), true);
  assert.equal(blog.context.window.LUXUREAT_ARTICLE_DATA.articles[blog.source].cmsHtml, '<p>Current</p>');
  assert.equal(blog.requests.length, 2, 'The deferred reader reuses both in-flight requests');

  for (const [kind, hash] of [['recipe', '#reader-zh-recipe-sample'], ['news', '#news-sample']]) {
    const entry = setup(kind, {hash});
    assert.deepEqual(entry.initial, [[entry.url, 'no-store']]);
    await entry.body();
    assert.equal(entry.requests.length, 1);
    await entry.body();
    assert.equal(entry.requests.length, 2, 'The second open must recheck WordPress');
  }
  for (const options of [{hash: '#news-other'}, {hash: '#reader-zh-academy-other'}, {connection: {saveData: true}},
    {connection: {effectiveType: 'slow-2g'}}, {connection: {effectiveType: '2g'}}, {host: 'https://other.test/'}]) {
    assert.deepEqual(setup('blog', options).initial, []);
  }
  assert.deepEqual(setup('product').initial, []);
  const expired = setup('news');
  expired.expire();
  await expired.body();
  assert.equal(expired.requests.length, 2);
  for (const status of [0, 500, 404]) {
    const entry = setup('news', {respond: (_, n) => {
      if (n === 1 && !status) throw Error('Offline');
      return {status: n === 1 ? status : 200};
    }});
    assert.equal((await entry.body()).status, status === 404 ? 404 : 200);
    assert.equal(entry.requests.length, status === 404 ? 1 : 2);
  }
  console.log('PASS current reader prefetch, index revalidation, expiry, retry, hash and data-saving isolation.');
})().catch(error => { console.error(error); process.exitCode = 1; });
