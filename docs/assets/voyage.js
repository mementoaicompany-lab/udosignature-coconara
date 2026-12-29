// One journey per visit. A manual selection stays on that step until play.
(() => {
  'use strict';
  const root = document.getElementById('voyage');
  if (!root) return;
  const stages = [...root.querySelectorAll('[data-stage]')];
  const play = root.querySelector('[data-transport]');
  const track = root.querySelector('.vj-track span');
  const motion = document.querySelector('.udo-motion');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const events = { signal: window.udoPage?.signal };
  const duration = [4800, 7600, 5500, 5500];
  let visible = !('IntersectionObserver' in window);
  let paused = reduced.matches || !!navigator.connection?.saveData || motion?.classList.contains('udo-start');
  let index = 0, elapsed = 0, previous = null, raf = 0;
  const done = () => index === stages.length - 1 && elapsed >= duration[index];
  function progress() {
    track.style.transform = 'scaleX(' + (index + elapsed / duration[index]) / stages.length + ')';
  }
  function select(value) {
    index = value;
    elapsed = 0;
    root.dataset.stop = String(index + 1);
    stages.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    progress();
  }
  function tick(now) {
    elapsed += previous === null ? 0 : Math.min(now - previous, 150);
    previous = now;
    if (elapsed >= duration[index]) {
      if (done()) {
        elapsed = duration[index];
        progress();
        paused = true;
        sync();
        return;
      }
      select(index + 1);
    }
    progress();
    raf = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(raf);
    previous = null;
    const active = !paused && visible && !document.hidden;
    root.toggleAttribute('data-active', active);
    root.toggleAttribute('data-hold', !!paused);
    play.setAttribute('aria-label', done() ? '길 안내 다시 재생' : paused ? '길 안내 재생' : '길 안내 일시정지');
    if (active) raf = requestAnimationFrame(tick);
  }
  function replay() {
    paused = false;
    root.removeAttribute('data-still');
    select(0);
    sync();
  }
  stages.forEach((button, i) => {
    button.disabled = false;
    button.addEventListener('click', () => {
      paused = true;
      root.setAttribute('data-still', '');
      select(i);
      sync();
    }, events);
  });
  play.addEventListener('click', () => {
    if (done()) return replay();
    paused = !paused;
    root.removeAttribute('data-still');
    sync();
  }, events);
  root.querySelector('[data-replay]').addEventListener('click', replay, events);
  root.querySelector('.vj-controls').hidden = false;
  document.addEventListener('visibilitychange', sync, events);
  const preference = () => {
    if (reduced.matches || motion?.classList.contains('udo-start')) {
      paused = true;
      sync();
    }
  };
  reduced.addEventListener?.('change', preference, events);
  const observer = new MutationObserver(preference);
  if (motion) observer.observe(motion, {attributes:true, attributeFilter:['class']});
  const viewport = 'IntersectionObserver' in window && new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio >= .3;
    sync();
  }, {threshold:[0,.3]});
  if (viewport) viewport.observe(root.querySelector('.vj-stage'));
  sync();
  window.udoPage?.dispose(() => {
    cancelAnimationFrame(raf);
    observer.disconnect();
    if (viewport) viewport.disconnect();
  });
})();
