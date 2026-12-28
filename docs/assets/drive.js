// One brief, silent coastal shot for the model selected in the estimator.
// With JavaScript disabled the same live illustration stays in the frame.
(() => {
  const stage = document.querySelector('#scene-car');
  const frame = document.querySelector('.test-ride');
  if (!stage || !frame || !window.matchMedia) return;
  const events = {signal: window.udoPage?.signal};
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

  const stepper = frame.querySelector('.film-steps');
  const progress = frame.querySelector('.film-progress');
  const title = frame.querySelector('.film-title');
  const index = frame.querySelector('.film-index b');
  const picker = document.getElementById('rental-calculator');
  if (!picker || !stepper || picker.disabled) return;
  const group = [...picker.querySelectorAll('input[name=guests]')];
  const models = [...picker.querySelectorAll('input[name=model]')];
  const names = JSON.parse(document.getElementById('rental-data').textContent).vehicles;
  const theatre = frame.closest('.first-stop');
  const goal = document.getElementById('selection');

  // Both the reel and the quote use the native radio change handler. Never
  // silently change a solo party to a couple when browsing two-seaters.
  function step(direction) {
    if (picker.disabled || stepper.hidden) return;
    const selected = models.findIndex(radio=>radio.checked);
    models[(selected+direction+models.length)%models.length].click();
  }
  stepper.children[0].onclick=()=>step(-1);
  stepper.children[1].onclick=()=>step(1);
  let swipe;
  frame.addEventListener('pointerdown',e=>{
    swipe = e.isPrimary && e.pointerType!=='mouse' && !e.target.closest('button')
      ? {id:e.pointerId,x:e.clientX,y:e.clientY} : null;
  });
  frame.addEventListener('pointerup',e=>{
    if (!swipe || swipe.id!==e.pointerId) return;
    const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
    swipe=null;
    if (Math.abs(dx)>Math.max(40,Math.abs(dy)*1.6)) step(dx<0?1:-1);
  });
  frame.addEventListener('pointercancel',()=>{swipe=null});

  // The comparison shows one vehicle. Start with its seat count unless the
  // visitor has already told us their party size or opened a shared quote.
  let suggesting = false;
  for (const radio of group) radio.addEventListener('click', ()=>{
    if (!suggesting) picker.dataset.partyChosen='yes';
  });
  function suggestParty(seats) {
    suggesting = true;
    try { group.find(radio=>Number(radio.value)===seats).click(); }
    finally { suggesting = false; }
  }

  for (const button of document.querySelectorAll('.line-pick, .party-options button[data-guests]')) {
    button.hidden=false;
    button.onclick = ()=>{
      const party = group.find(radio=>radio.value===button.dataset.guests);
      const model = models.find(radio=>radio.value===button.dataset.model);
      if (party) {
        party.click();
        if (models.find(radio=>radio.checked).value==='coco') models.find(radio=>radio.value==='fami').click();
      }
      if (model) {
        if (!picker.dataset.partyChosen) suggestParty(names[model.value].seats);
        if (model.disabled) return;
        model.click();
      }
      if (!location.hash.startsWith('#selection')) {
        history.pushState(null,'','#selection');
        window.dispatchEvent(new Event('coco:section'));
      }
      goal.focus({preventScroll:true});
      const section = theatre.offsetHeight<=innerHeight-20 ? theatre : goal;
      section.scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'});
    };
  }

  function refreshControls() {
    const isSolo=group[0].checked;
    stepper.hidden=isSolo||picker.disabled;
    document.querySelectorAll('.line-pick').forEach(button=>{
      const unavailable=isSolo&&!!picker.dataset.partyChosen&&button.dataset.model!=='coco';
      button.disabled=unavailable;
      button.firstChild.textContent=unavailable?'2인 전용 ':names[button.dataset.model].name+' 선택 ';
    });
  }
  picker.addEventListener('input',refreshControls);
  picker.addEventListener('click',refreshControls);
  window.addEventListener('pageshow',refreshControls,events);
  refreshControls();

  let playhead=null;
  function filmTime() {
    playhead=null;
    const fraction=player.duration>0 ? player.currentTime/player.duration : 0;
    progress.firstElementChild.style.transform='scaleX('+fraction+')';
    if (!reduced.matches && !player.paused && !player.ended && !film.hidden && !document.hidden) {
      playhead=requestAnimationFrame(filmTime);
    }
  }
  function repaintTime(){
    if(playhead!==null)cancelAnimationFrame(playhead);
    filmTime();
  }

  function updateTitles() {
    const keys=stage.dataset.ids.split('+');
    const current=keys.map(k=>names[k].name).join(' + ');
    index.textContent=String(models.findIndex(r=>r.value===keys[0])+1).padStart(2,'0');
    frame.dataset.vehicle=keys[0];
    frame.querySelector('.film-seats').textContent=keys.length>1?'2인승 전기차와 1인승 스쿠터':names[keys[0]].style;
    if(title.textContent!==current){
      title.textContent=current;
      if(!reduced.matches) {
        const timing={duration:440,easing:'cubic-bezier(.16,1,.3,1)'};
        title.animate?.([{transform:'translateY(25%)',opacity:0},{transform:'none',opacity:1}],timing);
        (film.hidden?drawing:film).animate?.([{opacity:.6,transform:'scale(1.025)'},{opacity:1,transform:'none'}],timing);
      }
    }
    refreshControls();
  }

  const amount=document.getElementById('amount');
  let lastAmount=amount.textContent;
  const amountObserver = new MutationObserver(()=>{
    if(lastAmount!==amount.textContent&&!reduced.matches){
      amount.animate?.([{transform:'translateY(6px)',opacity:.3},{transform:'none',opacity:1}],
        {duration:250,easing:'ease-out'});
    }
    lastAmount=amount.textContent;
    refreshControls();
  });
  amountObserver.observe(amount,{childList:true});

  function status() {
    if (events.signal?.aborted) return;
    repaintTime();
    const playing = !player.paused && !player.ended;
    toggle.classList.toggle('is-playing',playing);
    toggle.setAttribute('aria-label', playing ? '주행 영상 멈추기' : player.ended ? '주행 영상 다시 보기' : '주행 영상 재생');
  }
  function playIfVisible() {
    if (events.signal?.aborted) return;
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
    progress.hidden = !showFilm || reduced.matches;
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
      film.hidden = switcher.hidden = progress.hidden = true;
      drawing.hidden = false;
    } else displayMode();
    updateTitles();
  }
  player.addEventListener('ended',()=>{wantsPlayback=false;status()});
  player.addEventListener('playing',status);
  player.addEventListener('play',status);
  player.addEventListener('pause',status);
  player.addEventListener('error',()=>{
    if (!player.hasAttribute('src')) return;
    film.hidden = switcher.hidden = progress.hidden = true;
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
  },events);
  document.addEventListener('visibilitychange',playIfVisible,events);
  const vehicleObserver = new MutationObserver(updateVehicle);
  vehicleObserver.observe(stage,{attributeFilter:['data-ids']});
  let observer;
  window.udoPage?.dispose(()=>{
    amountObserver.disconnect();
    vehicleObserver.disconnect();
    observer?.disconnect();
    if (playhead!==null) cancelAnimationFrame(playhead);
    player.pause();
    player.removeAttribute('src');
    player.load();
  });
  updateVehicle();
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(([entry])=>{
      inView=entry.isIntersecting;
      playIfVisible();
    },{threshold:0.15});
    observer.observe(frame);
  } else {
    inView = true;
    playIfVisible();
  }
})();

(() => {
  const lessons = [...document.querySelectorAll('.lesson')];
  if (!lessons.length) return;
  const events = {signal: window.udoPage?.signal};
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
    },events);
    document.addEventListener('visibilitychange',()=>{if(document.hidden) film.pause()},events);
    window.udoPage?.dispose(()=>{
      film.pause();
      film.removeAttribute('src');
      film.load();
    });
  }
  window.addEventListener('hashchange',followLink,events);
  if (window.udoPage) window.udoPage.ready(followLink);
  else followLink();
})();
