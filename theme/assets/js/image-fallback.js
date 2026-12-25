// Parsing, preloads and lazy cards all start with WordPress. Only a failed
// versioned candidate can trigger an external request. Keep src as the last
// resort when an intermediate size or the CDN is unavailable.
(() => {
  const prefix = '__LUXUREAT_CDN__';
  const key = 'luxImageCdnFailed';
  const pending = new WeakMap();
  const candidate = /^https:\/\/luxureat\.cn\/wp-content\/uploads\/\d{4}\/\d{2}\/[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:jpe?g|png|webp)\?v=\d+$/i;
  let unavailable = false;
  try { unavailable = sessionStorage.getItem(key) === '1'; } catch {}

  function finish(img, failed) {
    const attempt = pending.get(img);
    if (!attempt) return;
    clearTimeout(attempt.timer);
    pending.delete(img);
    // A gallery can reuse the same element for a different product.
    if (!failed || img.srcset !== attempt.url || img.src !== attempt.src) return;
    unavailable = true;
    try { sessionStorage.setItem(key, '1'); } catch {}
    img.removeAttribute('srcset');
  }

  document.addEventListener('load', ({target}) => finish(target, false), true);
  document.addEventListener('error', ({target: img}) => {
    if (!(img instanceof HTMLImageElement)) return;
    if (pending.has(img)) return finish(img, true);
    const url = img.currentSrc;
    if (!candidate.test(url) || !img.src || !img.srcset.split(',').some(item => item.trim().startsWith(url + ' '))) return;
    if (unavailable) {
      img.removeAttribute('srcset');
      return;
    }
    const backup = prefix + url.replace('?v=', '%3Fv%3D');
    const timer = setTimeout(() => finish(img, true), 2500);
    pending.set(img, {url:backup, src:img.src, timer});
    img.srcset = backup;
  }, true);
})();
