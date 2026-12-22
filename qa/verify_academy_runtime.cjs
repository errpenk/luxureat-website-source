const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('theme/assets/js/academy.js', 'utf8');
const loader = source.slice(source.indexOf('let academyIndexRequest;'), source.indexOf('window.luxLoadAcademyArticle ='));
const id = 'en-academy-test';
async function run(record, ok = true) {
  const calls = [];
  const context = {
    window: { LUXUREAT_WP_CONTENT: '/wp-json/luxureat/v1/content/', LUXUREAT_ACADEMY_DATA: { articles: { [id]: { slug: 'test', title: 'Old index' } } } },
    academyArticleLoading: new Map(),
    warmAcademyImages: html => {context.warmed=html;},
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
  assert.equal(success.context.warmed,record.cmsHtml);
  assert.equal(success.calls[0].url, '/wp-json/luxureat/v1/content/blog/en/' + id);
  assert.equal(success.context.window.LUXUREAT_ARTICLE_DATA.articles[id].cmsHtml, record.cmsHtml);
  assert.equal(success.context.window.LUXUREAT_CMS.blog[id + ':en'].title, record.title);
  assert.equal((await run({...record, cmsHtml: ''})).ready, true);
  for (const [value, ok] of [[record, false], [{...record, lang: 'zh'}, true], [{...record, source: 'other'}, true], [{...record, cmsHtml: null}, true]]) {
    const result = await run(value, ok);
    assert.equal(result.ready, false);
    assert.equal(result.context.warmed,undefined);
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

(async()=>{
 let handler,opened;
 const id='en-academy-retry';
 const trigger={dataset:{readerOpen:id},click(){throw Error('A retry button detached by loading feedback cannot replay a DOM click');}};
 const c={window:{LUXUREAT_WP_CONTENT:'/api/',LUXUREAT_ARTICLE_DATA:{articles:{[id]:{title:'Current title'}}},luxReaderReady:true,luxReaderLoading:()=>()=>true,luxOpenReader:value=>{opened=value;}},document:{addEventListener(type,fn){if(type==='click')handler=fn;}},loadAcademyReader:async()=>true,loadAcademyArticle:async()=>true};
 vm.runInNewContext(source.slice(source.indexOf('const academyTriggerSelector ='),source.indexOf('function initCaviarAcademy()')),c);
 handler({target:{closest:()=>trigger},preventDefault(){},stopImmediatePropagation(){}});await new Promise(setImmediate);
 assert.equal(opened,id);
 let mounted=true;
 trigger.closest=()=>mounted;
 c.window.luxReaderLoading=(_,child)=>{assert.equal(child,id);mounted=false;return ()=>true;};
 c.window.luxOpenReader=(_,nested)=>{opened=nested;};
 handler({target:{closest:()=>trigger},preventDefault(){},stopImmediatePropagation(){}});await new Promise(setImmediate);
 assert.equal(opened,true,'Uncached related articles retain the parent after the trigger is removed');
 console.log('PASS academy retry opens the reader directly after the original button is replaced.');
})().catch(error=>{console.error(error);process.exitCode=1;});

// Use a mixed-language index to test membership and restoration across views.
{
  const js = fs.readFileSync('theme/assets/js/journal.js', 'utf8');
  const scope = {};
  vm.runInNewContext(js.slice(js.indexOf('const luxBlogDraws'), js.indexOf('async function initLuxReader')), scope);
  const draw = scope.luxBlogRecommendations;
  const index = {};
  for (const lang of ['en','zh']) {
    for (const slug of ['parent','one','two','shared','other']) {
      const topic = ['shared','other'].includes(slug) ? 'second' : 'first';
      index[lang+'-academy-'+slug] = {lang,slug,topic,additionalSeries:slug==='shared'?'first':''};
    }
  }
  const first = Array.from(draw(index['zh-academy-parent'], index, false));
  assert.deepEqual(first.slice().sort(), ['zh-academy-one','zh-academy-shared','zh-academy-two']);
  assert.deepEqual(Array.from(draw(index['zh-academy-parent'], index, true)),first);
  assert.deepEqual(Array.from(draw(index['en-academy-parent'], index, false)),first.map(k=>k.replace(/^zh/,'en')));
  delete index['en-academy-one'];
  assert.equal(draw(index['en-academy-parent'], index, true).length,2);
  console.log('PASS blog recommendations exclude self and unrelated entries, match translations and restore the reading trail.');
}

{
 const warmSource=source.slice(source.indexOf('function warmAcademyImages'),source.indexOf('let academyIndexRequest;'));
 const images=[];
 const fixtures=[1,2,3].map(n=>({srcset:'card'+n+'.webp 768w, large'+n+'.webp 1200w',getAttribute:()=>n+'.webp',closest:()=>false}));
 const c={navigator:{connection:{}},matchMedia:()=>({matches:true}),Image:class {constructor(){images.push(this);}},
  document:{createElement:tag=>{assert.equal(tag,'template');return {content:{querySelectorAll:()=>fixtures}};}}};
 vm.runInNewContext(warmSource,c);
 c.warmAcademyImages('sample');
 assert.equal(images.length,2);
 assert.equal(images[0].srcset,fixtures[0].srcset);
 assert.equal(images[1].fetchPriority,'high');
 c.navigator.connection.saveData=true;c.warmAcademyImages('sample');
 c.navigator.connection={effectiveType:'2g'};c.warmAcademyImages('sample');
 c.navigator.connection={};c.matchMedia=()=>({matches:false});c.warmAcademyImages('sample');
 assert.equal(images.length,2);
}
