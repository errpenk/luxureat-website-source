const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/academy.js', 'utf8');
const loader = source.slice(source.indexOf('const loadAcademyArticle ='), source.indexOf('window.luxLoadAcademyArticle ='));
const id = 'en-academy-test';
async function run(record, ok = true) {
  const calls = [];
  const context = {
    window: { LUXUREAT_WP_CONTENT: '/wp-json/luxureat/v1/content/', LUXUREAT_ACADEMY_DATA: { articles: { [id]: { slug: 'test', title: 'Old index' } } } },
    academyArticleLoading: new Map(),
    loadAcademyReader: async () => true,
    loadScript: async () => { throw Error('Theme body must not be requested'); },
    fetch: async (url, options) => { calls.push({url, options}); return { ok, json: async () => record }; },
  };
  vm.createContext(context);
  vm.runInContext(loader + '\nglobalThis.load = loadAcademyArticle;', context);
  const ready = await context.load(id);
  return { context, ready, calls };
}
(async () => {
  const record = { source: id, lang: 'en', kind: 'blog', title: 'WordPress title', intro: 'Edited summary', cmsHtml: '<p>Edited body</p>' };
  const success = await run(record);
  assert.equal(success.ready, true);
  assert.equal(success.calls[0].url, '/wp-json/luxureat/v1/content/blog/en/' + id);
  assert.equal(success.context.window.LUXUREAT_ARTICLE_DATA.articles[id].cmsHtml, record.cmsHtml);
  assert.equal(success.context.window.LUXUREAT_CMS.blog[id + ':en'].title, record.title);
  assert.equal((await run({...record, cmsHtml: ''})).ready, true);
  for (const [value, ok] of [[record, false], [{...record, lang: 'zh'}, true], [{...record, source: 'other'}, true], [{...record, cmsHtml: null}, true]]) {
    const result = await run(value, ok);
    assert.equal(result.ready, false);
    assert.equal(result.context.academyArticleLoading.has(id), false, 'Failed request must be retryable');
    assert.equal(result.context.window.LUXUREAT_ARTICLE_DATA, undefined, 'Failure must not install a theme fallback');
  }
  console.log('PASS WordPress-only lazy body, empty body, language/identity checks, retry after failure.');
})().catch(error => { console.error(error); process.exitCode = 1; });

(async()=>{
 let attempts=0;
 const c={window:{},document:{readyState:'complete'},loadScript:async()=>{attempts++;if(attempts===1)return false;c.window.luxReaderReady=true;return true;},academyReaderLoading:undefined};
 vm.runInNewContext(source.slice(source.indexOf('const loadAcademyReader ='),source.indexOf('const applyAcademyCms ='))+'globalThis.load=loadAcademyReader;',c);
 assert.equal(await c.load(),false);assert.equal(await c.load(),true);assert.equal(attempts,2);
 console.log('PASS a failed reader runtime download can be retried.');
})().catch(error=>{console.error(error);process.exitCode=1;});
