// One brief, silent coastal shot for the model selected in the estimator.
// With JavaScript disabled the same live illustration stays in the frame.
(() => {
  const stage = document.querySelector('#scene-car');
  const frame = document.querySelector('.test-ride');
  if (!stage || !frame || !window.matchMedia) return;
  const drawing = frame.querySelector('.illustrated-coast');
  const film = frame.querySelector('.ride-clip');
  const player = film.querySelector('video');
  const switcher = frame.querySelector('.ride-switch');
  const toggle = film.querySelector('.ride-player');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const labels = {coco:'코코를 한 대씩 타고', fami:'파미를 둘이 타고', open:'오픈카에 나란히 앉아'};
  const saveData = navigator.connection?.saveData;
  let id;
  let showFilm = !reduced.matches && !saveData;
  let inView = false;
  let wantsPlayback = showFilm;
  let userPaused = false;

  function status() {
    const playing = !player.paused && !player.ended;
    toggle.classList.toggle('is-playing',playing);
    toggle.setAttribute('aria-label', playing ? '주행 영상 멈추기' : player.ended ? '주행 영상 다시 보기' : '주행 영상 재생');
  }
  function playIfVisible() {
    if (!wantsPlayback || !inView || document.hidden || film.hidden) {
      player.pause();
      return;
    }
    const src = '/assets/drive-'+id+'.mp4';
    if (player.getAttribute('src') !== src) player.src = src;
    player.muted = true;
    if (player.ended) player.currentTime = 0;
    player.play().catch(status);
  }
  function displayMode() {
    film.hidden = !showFilm;
    drawing.hidden = showFilm;
    switcher.textContent = showFilm ? '차량 그림 보기' : '주행 영상 보기';
    switcher.hidden = false;
    playIfVisible();
  }
  function updateVehicle() {
    // For a mixed group, show both required vehicle types together.
    const next = stage.dataset.ids.split('+')[0];
    if (!Object.hasOwn(labels,next)) return;
    if (next !== id) {
      id = next;
      player.pause();
      player.removeAttribute('src');
      player.poster = '/assets/drive-'+id+'.webp';
      player.setAttribute('aria-label',labels[id]+' 우도 해안도로를 달리는 모습');
      player.load();
      status();
      wantsPlayback = !userPaused && !reduced.matches && !saveData;
    }
    if (stage.dataset.ids.includes('+')) {
      player.pause();
      film.hidden = switcher.hidden = true;
      drawing.hidden = false;
    } else displayMode();
  }
  player.addEventListener('ended',()=>{wantsPlayback=false;status()});
  player.addEventListener('play',status);
  player.addEventListener('pause',status);
  player.addEventListener('error',()=>{
    if (!player.hasAttribute('src')) return;
    film.hidden = switcher.hidden = true;
    drawing.hidden = false;
  });
  switcher.addEventListener('click',()=>{
    showFilm = !showFilm;
    wantsPlayback = showFilm && !userPaused;
    displayMode();
  });
  toggle.addEventListener('click',()=>{
    wantsPlayback = player.paused;
    userPaused = !wantsPlayback;
    playIfVisible();
  });
  reduced.addEventListener?.('change',()=>{
    if (reduced.matches) {
      showFilm = wantsPlayback = false;
      updateVehicle();
    }
  });
  document.addEventListener('visibilitychange',playIfVisible);
  new MutationObserver(updateVehicle).observe(stage,{attributeFilter:['data-ids']});
  updateVehicle();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry])=>{
      inView=entry.isIntersecting;
      playIfVisible();
    },{threshold:0.15}).observe(frame);
  } else {
    inView = true;
    playIfVisible();
  }
})();

(() => {
  const lessons = [...document.querySelectorAll('.lesson')];
  if (!lessons.length) return;
  const followLink = () => {
    const target = lessons.find(item => '#'+item.id === location.hash);
    if (!target) return;
    target.open = true;
    target.scrollIntoView({block:'start'});
  };
  for (const lesson of lessons) {
    const film = lesson.querySelector('video');
    lesson.addEventListener('toggle',()=>{
      if (!lesson.open) film.pause();
      else for (const other of lessons) {
        if (other !== lesson) other.open = false;
      }
    });
    film.addEventListener('error',()=>{
      film.hidden = true;
      lesson.querySelector('p').textContent = '영상을 불러오지 못했어요. 출발 전 매장 직원과 함께 조작법을 확인해 주세요.';
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden) film.pause()});
  }
  window.addEventListener('hashchange',followLink);
  followLink();
})();
