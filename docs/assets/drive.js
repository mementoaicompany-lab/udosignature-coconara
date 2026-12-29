// One player per page. Only request the selected movie, in a user gesture.
(() => {
  const screen = document.querySelector('#cinema');
  if (!screen?.showModal) return;
  const player = screen.querySelector('video');
  const failure = screen.querySelector('[role="alert"]');
  const title = screen.querySelector('h2');
  function clear() {
    player.pause();
    player.removeAttribute('src');
    player.load();
    failure.hidden = true;
  }
  function fail() {
    if (screen.open && player.error) failure.hidden = false;
  }
  for (const link of document.querySelectorAll('a[data-cinema]')) {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
      event.preventDefault();
      title.textContent = link.dataset.cinema;
      player.setAttribute('aria-label', title.textContent);
      player.poster = link.querySelector('img').src;
      failure.querySelector('a').href = player.src = link.href;
      screen.showModal();
      player.play().catch(fail);
    });
  }
  player.addEventListener('error', fail);
  screen.querySelector('button').addEventListener('click', () => screen.close());
  screen.addEventListener('click', e => { if (e.target === screen) screen.close(); });
  screen.addEventListener('close', clear);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen.open) player.pause();
  }, {signal:window.udoPage?.signal});
  window.udoPage?.dispose(() => {
    if (screen.open) { screen.close(); clear(); }
  });
})();

// A single three-second silent approach, never a second soundtrack.
(() => {
  const clip = document.querySelector('.drive-glimpse');
  if (!clip || !window.IntersectionObserver || !window.matchMedia ||
      matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData) return;
  const motion = document.querySelector('.udo-motion');
  let stopped = false;
  const stop = () => {
    stopped = true;
    if (!clip.paused) clip.pause();
    observer.disconnect();
    change.disconnect();
  };
  const change = new MutationObserver(() => {
    if (motion?.classList.contains('udo-start')) stop();
  });
  const observer = new IntersectionObserver(([entry]) => {
    if (stopped || !entry.isIntersecting || document.hidden || motion?.classList.contains('udo-start')) return;
    observer.disconnect();
    clip.muted = true;
    clip.src = '/assets/drive-fami.mp4';
    clip.play().catch(stop);
  },{threshold:.4});
  clip.addEventListener('playing', () => clip.classList.add('visible'), {once:true});
  clip.addEventListener('ended', stop, {once:true});
  document.querySelector('.ad-film').addEventListener('click',stop,{once:true});
  if (motion) change.observe(motion,{attributeFilter:['class']});
  observer.observe(clip);
  window.udoPage?.dispose(stop);
})();
