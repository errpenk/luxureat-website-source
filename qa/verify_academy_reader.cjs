const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
(async () => {
  const { pages, scripts } = await import('../site.config.mjs');
  for (const page of pages.filter(page => page.key === 'blog')) assert(page.scripts.indexOf('reader-share') < page.scripts.indexOf('academy'));
  assert(scripts.academy.dependencies.includes('reader-share'));
  const source = fs.readFileSync('assets/js/academy.js','utf8');
  const callbacks = {};
  const appended = [];
  const id = 'zh-academy-luxureat-seafood-tartare-professional-table';
  const window = {LUXUREAT_ARTICLE_DATA:{articles:{[id]:{slug:'luxureat-seafood-tartare-professional-table',sections:[]}}}};
  const context = {window,URL,location:{href:'https://luxureat.cn/blog/',hash:''},document:{readyState:'complete',currentScript:{src:'https://luxureat.cn/assets/js/academy.js'},addEventListener:(type,fn)=>{callbacks[type]=fn;},createElement:()=>({}),body:{appendChild:script=>{appended.push(script.src);queueMicrotask(()=>{window.luxReaderReady=true;script.onload();});}}}};
  vm.runInNewContext(source.slice(0,source.indexOf('function initCaviarAcademy()')),context);
  let opened=0, prevented=false;
  const trigger={dataset:{readerOpen:id},click:()=>{let blocked=false;callbacks.click({target:{closest:()=>trigger},preventDefault(){blocked=true;},stopImmediatePropagation(){}});if(!blocked)opened++;}};
  callbacks.click({target:{closest:()=>trigger},preventDefault(){prevented=true;},stopImmediatePropagation(){}});
  await new Promise(resolve=>setImmediate(resolve));
  assert(prevented,'a cached article must still wait for reader initialization');
  assert.equal(opened,1,'the first tap must replay once after the reader is ready');
  assert.equal(appended.length,1);
  assert.equal(await window.luxLoadAcademyArticle(id),true);
  assert.equal(appended.length,1,'cached reads must not inject the reader twice');
  assert(!source.includes('topicNav.insertAdjacentHTML("beforeend"'));
  assert(source.includes('["olive", copy.olive], ["tartare", copy.tartare], ["pizza", copy.pizza]'));
  for(const lang of ['zh','en']) for(const slug of ['luxureat-seafood-tartare-professional-table','ugolini-luxureat-tartare-presentation']) {
    const articleContext={URL,document:{currentScript:{src:`https://luxureat.cn/assets/data/academy-articles/${lang}-academy-${slug}.js`}},window:{}};
    vm.runInNewContext(fs.readFileSync(`assets/data/academy-articles/${lang}-academy-${slug}.js`,'utf8'),articleContext);
    const article=articleContext.window.LUXUREAT_ARTICLE_DATA.articles[`${lang}-academy-${slug}`];
    assert(article.cmsHtml.startsWith('<p>'),'embedded image URLs must not truncate preceding article text');
    assert(article.cmsHtml.includes('https://luxureat.cn/assets/media/academy/tartare/fassona-'));
    assert(article.cmsHtml.includes('<h2>') && article.cmsHtml.includes('<figcaption>'));
    assert(!article.cmsHtml.includes('file:'));
    const html=fs.readFileSync(`.deploy/luxureat-static/pages/${lang}/blog/${slug}.php`,'utf8');
    assert(!html.includes('file:'));
  }
  console.log('Blog share dependencies, first-tap reader initialization, topic ordering and complete illustrated articles passed.');
})();

const initialTopicRule=fs.readFileSync('assets/js/academy.js','utf8').match(/setTopic\((\[[^\n]+?)\.includes\(requestedTopic\)/)[1];
assert(vm.runInNewContext(initialTopicRule+'.includes("tartare")'),'a direct #tartare menu entry must select the tartare filter on first load');
