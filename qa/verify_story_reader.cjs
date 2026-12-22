const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('theme/assets/js/journal.js','utf8');
const anchorCode=source.slice(source.indexOf('function initLuxAboutAnchor('),source.indexOf('async function initLuxReader()'));
function anchorHarness({hash='#current-section',found=true,following=true,root=true,supported=true}={}) {
 const events=new EventTarget(),calls=[],observers=[];
 const target={isConnected:true,scrollIntoView:options=>calls.push(JSON.parse(JSON.stringify(options)))};
 const mount={compareDocumentPosition:()=>following?4:2};
 class ResizeObserver {
  constructor(callback){this.callback=callback;observers.push(this);}
  observe(value){assert.equal(value,mount);this.resize();}
  disconnect(){this.disconnected=true;}
  resize(){if(!this.disconnected)this.callback();}
 }
 if(supported)events.ResizeObserver=ResizeObserver;
 const c={window:events,location:{hash},document:{getElementById:id=>{c.id=id;return found?target:null;}},Node:{DOCUMENT_POSITION_FOLLOWING:4},AbortController,ResizeObserver};
 vm.runInNewContext(anchorCode+'globalThis.start=initLuxAboutAnchor;',c);c.start(root?mount:null);
 return {events,calls,observers,target,c};
}
const anchor=anchorHarness();
assert.deepEqual(anchor.calls,[{behavior:'instant',block:'start'}]);
anchor.observers[0].resize();anchor.observers[0].resize();
assert.equal(anchor.calls.length,3,'Late story and image layout changes retain the requested section');
for(const type of ['wheel','touchstart','pointerdown','keydown','hashchange']) {
 const moved=anchorHarness();moved.events.dispatchEvent(new Event(type));moved.observers[0].resize();
 assert.equal(moved.calls.length,1,'User navigation must stop anchor retention: '+type);
 assert(moved.observers[0].disconnected);
}
for(const options of [{hash:''},{hash:'#%bad'},{found:false},{following:false},{root:false},{supported:false}]) assert.equal(anchorHarness(options).calls.length,0);
const changed=anchorHarness();changed.c.location.hash='#another-section';changed.observers[0].resize();assert.equal(changed.calls.length,1);
const removed=anchorHarness();removed.target.isConnected=false;removed.observers[0].resize();assert.equal(removed.calls.length,1);
const encoded=anchorHarness({hash:'#current%2Dsection'});assert.equal(encoded.c.id,'current-section');
assert(source.includes('initLuxAboutAnchor(aboutMount);'),'About anchor retention starts before the asynchronous story read');
console.log('PASS About fragments survive asynchronous layout changes and release on user input, hash changes or removed targets.');
const loader=source.slice(source.indexOf('  const loadStoryArticle = async'),source.indexOf('  let aboutArticle ='));
const start=source.indexOf('  const render = async (id, push)');const prefix=source.slice(start,source.indexOf('    setReaderHash(',start));
const article={source:'en-story-one',lang:'en',type:'story',title:'Current native title',opening:[],sections:[],sectionMedia:[],quoteHtml:''};
async function run({record={source:article.source,lang:'en',kind:'story',storyArticle:article},ok=true,cancel=false}={}){
 const c={enterView() {}, showReaderLoading: () => {}, readerRequest:0,lang:'en',articles:{'en-story-one':{type:'story',title:'Index title',sections:[['Forbidden old heading','Old prose']]}},window:{LUXUREAT_WP_CONTENT:'/wp-json/luxureat/v1/content/'},shown:0,body:{innerHTML:''},labels:()=>({}),escapeHtml:s=>s,showReader:()=>{c.failedShown=true;},fetch:async(url,options)=>{c.call={url,options};if(cancel)c.readerRequest++;return {ok,json:async()=>record};}};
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

const syncCards=source.slice(source.indexOf('  const syncReaderCards ='),source.indexOf('\n  const reader = document.createElement',source.indexOf('  const syncReaderCards =')));
for (const seasonal of [false,true]) {
 const attrs={src:'https://example.test/old.webp',srcset:'old.webp 320w',sizes:'50vw'};
 const image={style:{},getAttribute:key=>attrs[key],hasAttribute:key=>key in attrs,removeAttribute:key=>{delete attrs[key];},setAttribute:(key,value)=>{attrs[key]=value;}};
 const heading={querySelector:()=>null};
 const node={matches:selector=>seasonal&&selector==='.lux-journal-season-card',closest:()=>null,querySelector:selector=>selector==='img'?image:selector==='h1,h2,h3,h4'?heading:null,querySelectorAll:()=>[]};
 const trigger={dataset:{readerOpen:'en-test'},closest:selector=>selector.includes('lux-reader-card')?node:null};
 const record={title:'Current article',image:'https://example.test/article.webp',cardTitle:'Feature heading',cardImage:'https://example.test/feature.webp',cardPosition:'center 62%'};
 vm.runInNewContext(syncCards,{articles:{'en-test':record},document:{baseURI:'https://example.test/',querySelectorAll:()=>[trigger]},window:{luxImageSource:src=>src},URL});
 assert.equal(heading.textContent,seasonal?record.title:record.cardTitle);
 assert.equal(image.src,seasonal?record.image:record.cardImage);
 assert.equal(image.alt,heading.textContent);
 assert.equal(image.style.objectPosition,record.cardPosition);
 assert.equal(record.cardTitle,'Feature heading','Seasonal cards must not mutate the independent feature presentation');
 assert.equal(attrs.srcset,undefined,'Replacing a cover must remove stale responsive candidates');
}
console.log('PASS seasonal cards use article identity and product focal position while independent feature cards retain their presentation.');

// Related-card presentation follows the destination article, in both reader paths.
{
 const setStart=source.indexOf('  const caviarSpeciesSlugs =');
 const speciesCode=source.slice(setStart,source.indexOf('\n',setStart));
 const marker='article.related.map((relatedId) => {';
 const ending='}).join("")';
 const blocks=[];
 for(let offset=source.indexOf(marker);offset!==-1;offset=source.indexOf(marker,offset+marker.length)) {
  const end=source.indexOf(ending,offset);assert(end>offset);blocks.push(source.slice(offset,end+ending.length));
 }
 assert.equal(blocks.length,2,'Exercise both native CMS and structured article recommendations');
 const species=['beluga-caviar','baerii-caviar','kaluga-amur-caviar','white-sturgeon-caviar','sevruga-caviar','oscetra-caviar'];
 for(const block of blocks)for(const lang of ['zh','en'])for(const parent of ['sample-article',...species]) {
  const entries=[...species,'sample-ordinary','sample-wide'].map((slug,index)=>[`${lang}-academy-${slug}`,{slug,title:`Sample ${index}`,imageHtml:'<img src="/sample.png" alt="Sample">',wideCover:slug==='sample-wide'}]);
  const articles=Object.fromEntries(entries);
  const context={Set,articles,article:{slug:parent,related:[...entries.map(([id])=>id),`${lang}-academy-missing`]},escapeHtml:s=>String(s),copy:{read:'Read'},topicArt:()=>''};
  const media=source.slice(source.indexOf('  const topicArt ='), source.indexOf('  const textHero ='));
  const [id] = entries[0];
  context.window={LUXUREAT_ACADEMY_DATA:{articles:{[id]:{title:'Cached card',image:'card.webp',imageSrcset:'small.webp 300w, card.webp 768w'}}}};
  vm.runInNewContext(media+speciesCode+'\nhtml='+block+';',context);
  if (block.includes('relatedArt(')) {
   assert(context.html.includes('srcset="small.webp 300w, card.webp 768w"'));
   assert(context.html.includes('src="card.webp"') && context.html.includes('src="/sample.png"'));
  }
  const cards=[...context.html.matchAll(/<button\b([^>]*)>/g)];assert.equal(cards.length,entries.length,'Missing recommendations remain omitted');
  for(const [,attributes]of cards) {
   const id=attributes.match(/data-reader-related="([^"]+)"/)[1];
   assert.equal(attributes.includes('is-caviar-species-related'),species.includes(articles[id].slug),'Only the six destination identities receive the contained-image treatment');
   if(articles[id].wideCover)assert(attributes.includes('is-wide-cover'),'Unrelated authored wide-cover presentation is retained');
  }
 }
 console.log('PASS six-species recommendation framing follows each destination across languages and both reader paths, without leaking the parent style.');
}
