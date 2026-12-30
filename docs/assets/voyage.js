// The movie is the clock. A paused or unavailable movie leaves a matching still.
(() => {
  'use strict';
  const root = document.getElementById('voyage');
  if (!root) return;
  const video = root.querySelector('video');
  const stages = [...root.querySelectorAll('[data-stage]')];
  const captions = root.querySelectorAll('.vj-caption');
  const motion = document.querySelector('.udo-motion');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const events = {signal:window.udoPage?.signal};
  const seconds = 4;
  let visible = !window.IntersectionObserver;
  let inPage = true, pending = null;
  video.muted = true;

  function select(index, departing = false) {
    // Let the question leave with the passenger as the camera follows the ferry.
    root.toggleAttribute('data-departing', departing);
    if (Number(root.dataset.stop) === index + 1) return;
    root.dataset.stop = String(index + 1);
    stages.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === index));
      captions[i].toggleAttribute('data-current', i === index);
    });
  }
  function tick() {
    if (!video.paused && pending === null && !video.seeking) {
      const time = video.currentTime;
      select(Math.min(Math.floor(time / seconds), stages.length - 1), time >= 7 && time < 8);
    }
  }
  function seek() {
    if (pending === null || !video.readyState) return;
    video.currentTime = pending * seconds;
    pending = null;
  }
  function still() {
    root.removeAttribute('data-playing');
  }
  function sync() {
    if (!inPage || !visible || document.hidden || video.error ||
        reduced.matches || navigator.connection?.saveData || motion?.classList.contains('udo-start') ||
        document.querySelector('dialog[open]')) {
      video.pause();
      still();
      return;
    }
    seek();
    if (video.paused) video.play().catch(() => { if (video.paused) still(); });
  }

  stages.forEach((button, index) => {
    button.disabled = false;
    button.addEventListener('click', () => {
      select(index);
      pending = index;
      sync();
    }, events);
  });
  video.addEventListener('loadedmetadata', seek, events);
  video.addEventListener('playing', () => {
    if (!video.paused) root.setAttribute('data-playing', '');
  }, events);
  video.addEventListener('timeupdate', tick, events);
  video.addEventListener('seeked', tick, events);
  video.addEventListener('pause', still, events);
  video.addEventListener('error', still, events);
  document.addEventListener('visibilitychange', sync, events);
  window.addEventListener('pagehide', () => { inPage = false; sync(); }, events);
  window.addEventListener('pageshow', () => { inPage = true; sync(); }, events);
  reduced.addEventListener?.('change', sync, events);
  const settings = new MutationObserver(sync);
  if (motion) settings.observe(motion, {attributeFilter:['class']});
  for (const dialog of document.querySelectorAll('dialog')) settings.observe(dialog, {attributeFilter:['open']});
  const viewport = window.IntersectionObserver && new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  viewport?.observe(root.querySelector('.vj-stage'));
  sync();
  window.udoPage?.dispose(() => {
    inPage = false;
    settings.disconnect();
    viewport?.disconnect();
    video.pause();
    video.removeAttribute('src');
    video.load();
  });
})();
