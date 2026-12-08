const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('theme/assets/js/journal.js', 'utf8');
const prefix = source.slice(source.indexOf('  const render = async (id, push)'), source.indexOf('    if (push && currentId) stack.push(currentId);', source.indexOf('  const render = async (id, push)')));
const article = {source: 'en-recipe-current', lang: 'en', type: 'recipe', title: 'Current WP title', bodySlots: {ingredients: [], steps: [], nutrition: [], extraHtml: ''}};
async function run({record = {source: article.source, lang: 'en', kind: 'recipe', recipeArticle: article}, ok = true, cancel = false} = {}) {
  const context = {showReaderError: (title,id)=>{context.failed=id;},showReaderLoading: () => {}, readerRequest: 0, lang: 'en', articles: {'en-recipe-current': {type: 'recipe', title: 'Index title', recipe: {steps: ['Forbidden stale step']}}}, window: {LUXUREAT_WP_CONTENT: '/wp-json/luxureat/v1/content/'}, shown: 0, location: {assign: url => context.navigated = url}, fetch: async (url, options) => {context.request = {url, options}; if (cancel) context.readerRequest++; return {ok, json: async () => record};}};
  vm.createContext(context); vm.runInContext(prefix + '\nshown++; }; globalThis.render = render;', context);
  await context.render('en-recipe-current', false); return context;
}
(async () => {
  const current = await run(); assert.equal(current.shown, 1); assert.equal(current.articles['en-recipe-current'].title, article.title); assert.equal(current.request.url, '/wp-json/luxureat/v1/content/recipe/en/en-recipe-current');
  assert.equal(current.articles['en-recipe-current'].bodySlots.steps.length, 0, 'Empty steps must not use legacy recipe steps');
  for (const bad of [{ok: false}, {record: {source: 'other', lang: 'en', kind: 'recipe', recipeArticle: article}}, {record: {source: article.source, lang: 'zh', kind: 'recipe', recipeArticle: article}}, {record: {source: article.source, lang: 'en', kind: 'recipe', recipeArticle: {...article, bodySlots: null}}}]) {
    const result = await run(bad); assert.equal(result.shown, 0); assert.equal(result.navigated, undefined); assert.equal(result.failed, 'en-recipe-current');
  }
  const cancelled = await run({cancel: true}); assert.equal(cancelled.shown, 0); assert.equal(cancelled.navigated, undefined); assert.equal(cancelled.articles['en-recipe-current'].title, 'Index title');
  assert(source.includes('slots?.extraHtml') && source.includes('slots ? item : escapeHtml(item)'), 'Current authored tails and inline list formatting must be rendered');
  console.log('PASS recipe lazy body, public identity checks, in-dialog failure/retry, intentional empty lists, native formatting/tails and cancelled response isolation.');
})().catch(error => {console.error(error); process.exitCode = 1;});
