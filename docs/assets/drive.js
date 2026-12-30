// Watch the discounts themselves so stacked coupons each land on screen.
(() => {
  const stamps = document.querySelectorAll('.ticket-ink');
  if (!stamps.length || !window.IntersectionObserver) return;
  const reduced = window.matchMedia?.('(prefers-reduced-motion:reduce)');
  const observer = new IntersectionObserver(entries => {
    for (const {target, intersectionRatio} of entries) {
      if (intersectionRatio < .8) continue;
      observer.unobserve(target);
      if (reduced?.matches || document.querySelector('.udo-motion.udo-start,dialog[open]')) continue;
      target.classList.add('inked');
      target.addEventListener('animationend', () => target.classList.remove('inked'), {once:true});
    }
  }, {threshold:.8, rootMargin:'0px 0px -24px'});
  for (const stamp of stamps) observer.observe(stamp);
  window.udoPage?.dispose(() => observer.disconnect());
})();

// Each group has its own pause control. Fetch only clips that enter the viewport.
for (const [selector, label] of [['#benefits','혜택'], ['#vehicles','차량 비교']]) {
  const section = document.querySelector(selector);
  if (!section || !window.IntersectionObserver) continue;
  const toggle = section.querySelector('.ticket-toggle');
  const films = [...section.querySelectorAll('video[data-src]')];
  if (!toggle || !films.length) continue;
  const visible = new Set();
  const failed = new Set();
  const motion = document.querySelector('.udo-motion');
  const reduced = window.matchMedia?.('(prefers-reduced-motion:reduce)');
  const events = {signal:window.udoPage?.signal};
  let paused = false, disposed = false;
  const sync = () => {
    if (disposed || !section.isConnected) return;
    const still = reduced?.matches || navigator.connection?.saveData || motion?.classList.contains('udo-start');
    const active = !still && !paused && !document.hidden && !document.querySelector('dialog[open]');
    toggle.hidden = !!still || failed.size === films.length;
    toggle.classList.toggle('stopped',paused);
    toggle.setAttribute('aria-label',label + (paused ? ' 영상 재생' : ' 영상 일시정지'));
    toggle.querySelector('span').textContent = paused ? '영상 재생' : '영상 일시정지';
    for (const film of films) {
      // The comparison posters are the clips' opening frames. Fall back to the
      // original gallery photos on errors or when motion/data saving is on.
      film.classList.toggle('preview',film.hasAttribute('poster') && !still && !failed.has(film));
      if (still || failed.has(film)) film.classList.remove('ready');
      if (!active || !visible.has(film) || failed.has(film)) {
        if (!film.paused) film.pause();
      } else if (film.paused) {
        if (!film.hasAttribute('src')) film.src = film.dataset.src;
        film.play().catch(error => {
          if (disposed || error.name === 'AbortError') return;
          if (error.name === 'NotAllowedError') paused = true;
          else failed.add(film);
          sync();
        });
      }
    }
  };
  const viewport = new IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) {
      if (isIntersecting) visible.add(target);
      else visible.delete(target);
    }
    sync();
  });
  for (const film of films) {
    film.muted = true;
    film.addEventListener('playing',()=>film.classList.add('ready'),events);
    film.addEventListener('error',()=>{failed.add(film);sync();},events);
    viewport.observe(film);
  }
  toggle.addEventListener('click',()=>{paused=!paused;sync();},events);
  document.addEventListener('visibilitychange',sync,events);
  reduced?.addEventListener?.('change',sync,events);
  navigator.connection?.addEventListener?.('change',sync,events);
  const settings = new MutationObserver(sync);
  if (motion) settings.observe(motion,{attributeFilter:['class']});
  for (const dialog of document.querySelectorAll('dialog')) settings.observe(dialog,{attributeFilter:['open']});
  sync();
  window.udoPage?.dispose(()=>{
    disposed = true;
    viewport.disconnect();
    settings.disconnect();
    for (const film of films) {
      if (!film.hasAttribute('src')) continue;
      film.pause();
      film.removeAttribute('src');
      film.load();
    }
  });
}

// Broadcast and training clips open on request in a single shared dialog.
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

// Play the booking film in place. Offscreen pauses and browser
// restrictions must never override a visitor's explicit pause or sound choice.
(() => {
  const root = document.querySelector('.coco-reel');
  if (!root) return;
  const el = name => root.querySelector('.reel-' + name);
  const video = root.querySelector('video');
  const fallback = el('fallback');
  const controls = el('controls');
  const toggle = el('toggle'), sound = el('sound'), full = el('full');
  const seek = el('seek'), time = el('time');
  const events = {signal:window.udoPage?.signal};
  const motion = document.querySelector('.udo-motion');
  const reduced = window.matchMedia?.('(prefers-reduced-motion:reduce)');
  const portrait = window.matchMedia?.('(max-width:600px) and (orientation:portrait)');
  const wide = fallback.href;
  let firstSound = true, resumeAt = null, policyMuted = false;
  let pending = null;
  const automatic = () => !navigator.connection?.saveData && !reduced?.matches &&
    !motion?.classList.contains('udo-start');
  let disposed = false, blocked = false, visible = false, intent = 'auto', hoverTimer;
  const active = () => !disposed && !document.hidden && visible && !document.querySelector('dialog[open]');
  const load = () => {
    if (!video.getAttribute('src')) video.src = fallback.href;
  };
  function selectFilm() {
    // An orientation change should not lose a visitor's place or start a paused film.
    const tall = portrait?.matches;
    video.poster = tall ? video.dataset.tallPoster : video.dataset.widePoster;
    fallback.href = tall ? fallback.dataset.tall : wide;
    if (!video.hasAttribute('src') || video.src === fallback.href) return;
    pending = null;
    resumeAt ??= video.currentTime;
    video.preload = 'metadata';
    video.src = fallback.href;
    if (!video.paused) video.pause();
    sync();
  }
  const show = () => {
    clearTimeout(hoverTimer);
    root.classList.add('show-controls');
    if (!video.paused) hoverTimer = setTimeout(()=>root.classList.remove('show-controls'),2400);
  };
  function indicate() {
    const on = !video.paused;
    root.classList.toggle('running', on);
    toggle.setAttribute('aria-label', on ? '예약 안내 영상 일시정지' : '예약 안내 영상 재생');
    const silent = video.muted || !video.volume;
    root.classList.toggle('audible', !silent);
    sound.title = !silent ? '소리 끄기' : firstSound ? '소리 켜고 처음부터 보기' : '소리 켜기';
    sound.setAttribute('aria-label', '예약 안내 영상 ' + sound.title);
  }
  function play() {
    load();
    const request = pending = video.play();
    request.then(() => {
      if (pending === request) pending = null;
    }, error => {
      if (disposed || pending !== request) return;
      pending = null;
      if (error.name === 'AbortError') return;
      // Try sound first. A policy denial gets exactly one silent inline retry.
      if (error.name === 'NotAllowedError' && !video.muted) {
        video.muted = true;
        policyMuted = true;
        indicate();
        sync();
        return;
      }
      blocked = true;
      indicate();
      show();
    });
  }
  function sync() {
    if (!active() || intent === 'pause' || blocked || (intent === 'auto' && !automatic())) {
      pending = null;
      if (!video.paused && !video.webkitDisplayingFullscreen) video.pause();
    } else if (video.paused && !pending) play();
  }
  function change() {
    if (video.paused) {
      if (policyMuted) {
        policyMuted=false;
        video.muted=false;
      }
      intent='play';
      blocked=false;
      play();
    } else {
      intent='pause';
      pending=null;
      video.pause();
    }
    show();
  }
  const stamp = seconds => Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
  function tick() {
    const d = video.duration;
    if (!Number.isFinite(d) || !d) return;
    const t = video.currentTime;
    seek.max=String(Math.ceil(d));
    seek.value=String(Math.floor(t));
    seek.setAttribute('aria-valuetext',stamp(t)+' / '+stamp(d));
    seek.style.setProperty('--played',t/d*100+'%');
    time.textContent=stamp(t)+' / '+stamp(d);
  }
  // Motion and data preferences defer playback, not sound on an explicit play.
  video.muted=false;
  video.controls=false;
  selectFilm();
  portrait?.addEventListener?.('change',selectFilm,events);
  reduced?.addEventListener?.('change',sync,events);
  navigator.connection?.addEventListener?.('change',sync,events);
  video.addEventListener('timeupdate',tick);
  video.addEventListener('loadedmetadata',()=>{
    if (resumeAt !== null) {
      video.currentTime=resumeAt;
      resumeAt=null;
    }
    tick();
  });
  video.addEventListener('play',indicate);
  video.addEventListener('playing',()=>{
    if (!video.muted) firstSound=false;
    show();
  });
  video.addEventListener('pause',indicate);
  video.addEventListener('volumechange',indicate);
  video.addEventListener('error',()=>{
    if(disposed) return;
    controls.hidden=true;
    fallback.hidden=false;
  });
  seek.addEventListener('input',()=>{
    load();
    firstSound=false;
    resumeAt=null;
    video.currentTime=Number(seek.value);
    indicate();
    show();
  });
  toggle.addEventListener('click',change);
  // A tap on the picture starts sound only after a browser-imposed mute.
  // The pause button always pauses, even in the silent preview.
  video.addEventListener('click',()=>policyMuted ? toggleSound() : change());
  sound.addEventListener('click',toggleSound);
  function toggleSound(){
    policyMuted=false;
    if (firstSound && video.muted) {
      resumeAt=null;
      if (video.currentTime) video.currentTime=0;
    }
    firstSound=false;
    video.muted=!(video.muted || !video.volume);
    if (!video.volume) video.volume=1;
    if (!video.muted && video.paused) change();
    indicate();
    show();
  }
  document.addEventListener('fullscreenchange',()=>{
    full.setAttribute('aria-label',document.fullscreenElement===root?'예약 안내 영상 전체 화면 닫기':'예약 안내 영상 전체 화면');
    show();
  },events);
  full.hidden=!(root.requestFullscreen && document.fullscreenEnabled || video.webkitEnterFullscreen);
  full.addEventListener('click',async()=>{
    try {
      if (document.fullscreenElement===root) await document.exitFullscreen();
      else if (document.fullscreenEnabled) await root.requestFullscreen();
      else video.webkitEnterFullscreen();
    } catch {video.controls=true;controls.hidden=true;}
  });
  root.addEventListener('pointermove',show,{passive:true});
  root.addEventListener('focusin',show);
  document.addEventListener('visibilitychange',sync,events);
  fallback.hidden=true;
  controls.hidden=false;
  indicate();
  const observer = window.IntersectionObserver ? new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    root.classList.toggle('offscreen',!visible);
    window.dispatchEvent(new Event('udo:reel-visibility'));
    sync();
  }) : null;
  if (observer) observer.observe(root);
  else {visible=true;sync();}
  const settings = new MutationObserver(changes=>{
    if (intent !== 'pause' && changes.some(change=>change.target===motion)) intent='auto';
    sync();
  });
  if (motion) settings.observe(motion,{attributeFilter:['class']});
  for(const dialog of document.querySelectorAll('dialog')) settings.observe(dialog,{attributeFilter:['open']});
  window.udoPage?.dispose(()=>{
    disposed=true;
    settings.disconnect();
    observer?.disconnect();
    clearTimeout(hoverTimer);
    video.pause();
    video.removeAttribute('src');
    video.load();
  });
})();

// Let the headline and each visible group land on their own beat. On phones
// later stops stay ready until the visitor actually scrolls down to them.
(() => {
  const section = document.querySelector('.island-day');
  if (!section) return;
  const intro = section.querySelector('.day-intro');
  const stops = [...section.querySelectorAll('.day-route li')];
  const replay = section.querySelector('.day-replay');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const allowed = () => !reduce.matches && !document.hidden &&
    !document.querySelector('.udo-motion.udo-start,dialog[open]');

  function animate(items) {
    if (!allowed()) return;
    let delay = 0;
    for (const item of items) {
      item.style.setProperty('--beat', delay + 'ms');
      item.classList.add('stamped');
      delay += item === intro ? 240 : 365;
    }
  }

  const all = [intro, ...stops];
  const observer = window.IntersectionObserver && new IntersectionObserver(entries => {
    const visible = entries.filter(e => e.isIntersecting && e.intersectionRatio >= .42);
    for (const e of visible) observer.unobserve(e.target);
    animate(visible.map(e => e.target));
  }, {threshold: .42, rootMargin: '0px 0px -16px'});
  if (observer && !navigator.connection?.saveData) {
    for (const item of all) observer.observe(item);
  }

  replay.hidden = false;
  replay.addEventListener('click', () => {
    if (!allowed()) return;
    observer?.disconnect();
    for (const item of all) item.classList.remove('stamped');
    // Flush the old animation so even a second click restarts the sequence.
    void section.offsetWidth;
    animate(all);
  });
  window.udoPage?.dispose(() => observer?.disconnect());
})();

// Animate the road, but only change the selected vehicle on user input.
(() => {
  const page = document.querySelector('.boardwalk');
  if (!page) return;
  const stage = page.querySelector('.board-stage');
  const options = [...page.querySelectorAll('[data-pick]')];
  const controls = page.querySelector('.board-switch');
  const keys = options.map(button => button.dataset.pick);
  let index = keys.indexOf(page.dataset.ride);
  function select(next, focus = false) {
    next = (next + keys.length) % keys.length;
    if (next !== index) {
      index = next;
      const key = keys[index];
      page.classList.add('changing');
      page.dataset.ride = key;
      for (const car of page.querySelectorAll('[data-car]')) car.toggleAttribute('data-driving', car.dataset.car === key);
      options.forEach((button, i) => button.setAttribute('aria-pressed', String(index === i)));
      for (const spec of page.querySelectorAll('[data-spec]')) spec.hidden = spec.dataset.spec !== key;
    }
    if (focus) options[index].focus({preventScroll:true});
  }
  options.forEach((button, i) => {
    button.addEventListener('click', () => select(i));
    button.addEventListener('keydown', event => {
      const next = {ArrowLeft:i-1, ArrowRight:i+1, Home:0, End:keys.length-1}[event.key];
      if (!Number.isInteger(next)) return;
      event.preventDefault();
      select(next,true);
    });
  });
  controls.firstElementChild.onclick = () => select(index-1);
  controls.lastElementChild.onclick = () => select(index+1);
  let start;
  const scene = stage.querySelector('.board-scene');
  scene.addEventListener('pointerdown',e => {
    if (!e.isPrimary || e.button !== 0) return;
    scene.setPointerCapture?.(e.pointerId);
    start = {x:e.clientX,y:e.clientY};
  });
  scene.addEventListener('pointerup',e => {
    if (!e.isPrimary || !start) return;
    const dx=e.clientX-start.x,dy=e.clientY-start.y;
    start=null;
    if (Math.abs(dx)>Math.max(36,Math.abs(dy)*1.3)) select(index+(dx<0?1:-1));
  });
  scene.addEventListener('pointercancel',() => { start=null; });
  controls.hidden = page.querySelector('.board-picks').hidden = false;
  if (window.IntersectionObserver) {
    const observer = new IntersectionObserver(([entry]) => {
      page.classList.toggle('parked', !entry.isIntersecting);
    });
    observer.observe(stage);
    window.udoPage?.dispose(() => observer.disconnect());
  }
})();
