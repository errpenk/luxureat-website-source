const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('theme/assets/js/journal.js','utf8');
const loader=source.slice(source.indexOf('  const loadStoryArticle = async'),source.indexOf('  let aboutArticle ='));
const start=source.indexOf('  const render = async (id, push)');const prefix=source.slice(start,source.indexOf('    if (push && currentId) stack.push(currentId);',start));
const article={source:'en-story-one',lang:'en',type:'story',title:'Current native title',opening:[],sections:[],sectionMedia:[],quoteHtml:''};
async function run({record={source:article.source,lang:'en',kind:'story',storyArticle:article},ok=true,cancel=false}={}){
 const c={showReaderLoading: () => {}, readerRequest:0,lang:'en',articles:{'en-story-one':{type:'story',title:'Index title',sections:[['Forbidden old heading','Old prose']]}},window:{LUXUREAT_WP_CONTENT:'/wp-json/luxureat/v1/content/'},shown:0,body:{innerHTML:''},labels:()=>({}),escapeHtml:s=>s,showReader:()=>{c.failedShown=true;},fetch:async(url,options)=>{c.call={url,options};if(cancel)c.readerRequest++;return {ok,json:async()=>record};}};
 vm.createContext(c);vm.runInContext(loader+prefix+'\nshown++; globalThis.loaded=article; };globalThis.render=render;',c);await c.render('en-story-one');return c;
}
(async()=>{
 const current=await run();assert.equal(current.shown,1);assert.equal(current.call.url,'/wp-json/luxureat/v1/content/story/en/en-story-one');assert.deepEqual(current.loaded.sections,[]);assert.equal(current.articles['en-story-one'].title,'Index title');
 for(const options of [{ok:false},{record:{source:'other',lang:'en',kind:'story',storyArticle:article}},{record:{source:article.source,lang:'zh',kind:'story',storyArticle:article}},{record:{source:article.source,lang:'en',kind:'story',storyArticle:{...article,sections:null}}}]){const r=await run(options);assert.equal(r.shown,0);assert(r.body.innerHTML.includes('Retry')&&!r.body.innerHTML.includes('Old prose'));}
 const cancelled=await run({cancel:true});assert.equal(cancelled.shown,0);assert.equal(cancelled.failedShown,undefined);
 assert(source.includes('article.sections.length || article.type === "story"')&&source.includes('item?.type === "html" ? item.html')&&source.includes('initLuxScrollReveal(aboutMount)'));
 const art=source.slice(source.indexOf('  const topicArt ='),source.indexOf('  const render = async'));
 const c={escapeHtml:s=>s};vm.createContext(c);vm.runInContext(art+'globalThis.art=topicArt;',c);
 const native='<img src="current.webp" srcset="small.webp 320w, current.webp 1080w" sizes="auto, 50vw" loading="lazy">';
 assert.equal(c.art({imageHtml:native,image:'full.webp',title:'Current native cover'}),native);
 assert(c.art({image:'current.webp',title:'Current cover'}).includes('src="current.webp"'));
 assert(c.art({title:'No cover'}).includes('role="img"'));
 assert(source.includes('${item.imageHtml || `<img') && source.includes('${aboutArticle.imageHtml || `<img') && source.includes('${article.imageHtml || (article.image ?'));
 console.log('PASS native responsive image markup survives reader cover, related/archive cards and About gallery; existing artwork fallback is retained.');
 console.log('PASS story lazy native body, intentional empty body, strict public identity, failed/cancelled isolation, rich native prose and about-section animation initialization.');
})().catch(e=>{console.error(e);process.exitCode=1;});
