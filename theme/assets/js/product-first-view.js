// The responsive CSS and preload use one URL. Listen before parsing the
// link instead of issuing another request to discover when it finishes.
(() => {
  if (!matchMedia("(max-width: 767px)").matches) return;
  const waiting = [];
  const inputs = ["pointerdown", "keydown", "scroll", "touchstart"];
  let ready = false;
  window.luxAfterProductHero = start => ready ? start() : waiting.push(start);
  function release() {
    if (ready) return;
    ready = true;
    clearTimeout(timer);
    inputs.forEach(type => window.removeEventListener(type, release));
    waiting.splice(0).forEach(start => queueMicrotask(start));
  }
  function settled(event) {
    if (!event.target.matches?.("link[data-lux-product-hero]")) return;
    if (event.type === "error") document.documentElement.classList.add("lux-hero-backup");
    document.removeEventListener("load", settled, true);
    document.removeEventListener("error", settled, true);
    release();
  }
  // An early tap or a stalled preload must never block text or controls.
  const timer = setTimeout(release, 1800);
  inputs.forEach(type => window.addEventListener(type, release, {passive: true}));
  document.addEventListener("load", settled, true);
  document.addEventListener("error", settled, true);
})();
