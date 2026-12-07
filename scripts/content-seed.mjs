import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

// This manifest is input to the explicit admin migration, never a frontend content source.
export function contentSeed(sourceDir, products, galleries, events, stories) {
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const emphasis = value => escape(value).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  const normalize = value => {
    if (Array.isArray(value)) return value.map(normalize);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, normalize(v)]));
    return typeof value === 'string' ? value.replace(/(?:file|https?):\/\/[^\s"'<>]*?\/assets\/((?:media|documents)\/[a-zA-Z0-9/._-]+|[a-zA-Z0-9_-]+\.ics)/g, '__LUX_MEDIA__$1') : value;
  };
  const records = [];
  for (const product of products) {
    const data = normalize(product);
    data.videoUrls = (product.videoIds || []).map(id => `__LUX_MEDIA__media/products/videos/${id}.mp4`);
    data.showcaseVideoUrls = (product.showcaseVideoIds || []).map(id => `__LUX_MEDIA__media/products/videos/${id}.mp4`);
    const body = `<p>${escape(product.desc)}</p>${(product.descriptionSections || []).map(s => `<h2>${escape(s.title)}</h2><ul>${s.items.map(text => `<li>${escape(text)}</li>`).join('')}</ul>`).join('')}${product.detailDescription ? product.detailDescription.split(/\n\s*\n/).map(p => `<p>${escape(p)}</p>`).join('') : ''}${product.details?.length ? `<dl>${product.details.map(d => `<dt>${escape(d.label)}</dt><dd>${escape(d.value)}</dd>`).join('')}</dl>` : ''}`;
    records.push({kind:'product', id:`${product.lang}-${product.id}`, lang:product.lang, route:`${product.lang === 'en' ? 'en/' : ''}product/${product.id}`, title:product.title, excerpt:product.desc, body, cover:data.image, data, category:'luxureat-products'});
  }
  for (const item of galleries) for (const lang of ['zh', 'en']) {
    const {zh, en, collection, ...shared} = item;
    const data = normalize({...shared, [lang]:item[lang], ...(collection ? {collection:{[lang]:collection[lang]}} : {})});
    const body = item.kind === 'video' ? `<figure><video controls playsinline preload="none" poster="${escape(data.poster)}" src="${escape(data.src)}"></video></figure>` : `<figure><img src="${escape(data.src)}" alt="${escape(item[lang].title)}"></figure>`;
    records.push({kind:'gallery', id:item.id, lang, route:`${lang === 'en' ? 'en/' : ''}gallery/#event-${item.eventId}`, title:item[lang].title, excerpt:'', body, cover:data.poster || data.src, data, category:'luxureat-gallery'});
  }
  for (const item of events) {
    const {lang, copy, zh, en, ...shared} = item;
    const data = normalize({...shared, [lang]:copy});
    const body = (copy.sections || []).map(([heading, paragraphs]) => `<section><h3>${escape(heading)}</h3>${(Array.isArray(paragraphs) ? paragraphs : [paragraphs]).map(p => `<p>${emphasis(p)}</p>`).join('')}</section>`).join('') + (data.video ? `<figure class="lux-brand-news-media is-video"><video controls playsinline webkit-playsinline preload="metadata" width="${item.videoWidth || 720}" height="${item.videoHeight || 768}" poster="${escape(data.videoPoster || data.previewImage || data.image)}"><source src="${escape(data.video)}" type="video/mp4"></video><figcaption>${escape(item.videoSource?.[lang] || '')}</figcaption></figure>` : '') + (copy.quote ? `<blockquote>${escape(copy.quote)}</blockquote>` : '');
    records.push({kind:'event', id:item.id, lang, route:`${lang === 'en' ? 'en/' : ''}brand/#event-${item.id}`, title:copy.articleTitle || copy.title, excerpt:copy.intro || '', body, cover:data.brandCardImage || data.cardImage || data.image || data.poster, data, category:'luxureat-events'});
  }
  for (const {body, ...story} of stories) {
    const data = normalize(story);
    records.push({kind:'story', id:story.id, lang:story.lang, route:`${story.lang === 'en' ? 'en/' : ''}about-us/#reader-${story.id}`, title:story.title, excerpt:story.intro || '', body:normalize(body), cover:data.image, data, category:'luxureat-stories'});
  }
  const assets = {};
  for (const [order, record] of records.entries()) {
    record.order = order;
    record.media = [...new Set([...JSON.stringify(record).matchAll(/__LUX_MEDIA__((?:media|documents)\/[a-zA-Z0-9/._-]+|[a-zA-Z0-9_-]+\.ics)/g)].map(m => m[1]))];
    for (const name of record.media) {
      const file = path.join(sourceDir, 'assets', name);
      if (!fs.statSync(file).isFile()) throw new Error(`Missing migration original: ${name}`);
      assets[name] ||= {sha256:createHash('sha256').update(fs.readFileSync(file)).digest('hex'), bytes:fs.statSync(file).size};
    }
  }
  if (new Set(records.map(r => `${r.kind}:${r.id}:${r.lang}`)).size !== records.length) throw new Error('Duplicate migration identity');
  return {version:1, records, assets};
}
