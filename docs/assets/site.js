(() => {
  'use strict';
  // Independent, memory-only events. No provider, cookies, identifiers, network or legacy counter.
  window.udosignatureEvents = [];
  function openingDays(){
    const day=new Date(Date.now()+32400000).toISOString().slice(0,10);
    document.querySelectorAll('[data-closure]').forEach(row=>{row.hidden=row.dataset.closure<day;});
  }
  openingDays();
  window.addEventListener('pageshow',openingDays);
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden)openingDays(); });
  window.setInterval(()=>{ if(!document.hidden)openingDays(); },60000);
  const allowed = new Set(['booking_click','vehicle_detail_click','map_click','guide_click','inquiry_click','language_guide_click','content_click']);
  document.addEventListener('click', e => {
    const link = e.target.closest('a[data-event]'); if(!link || !allowed.has(link.dataset.event)) return;
    const detail = Object.freeze({ site: 'udosignature_coconara', event: link.dataset.event, page: document.body.dataset.page, vehicle: link.dataset.vehicle || null, placement: link.dataset.placement || 'content' });
    window.udosignatureEvents.push(detail); if(window.udosignatureEvents.length > 100) window.udosignatureEvents.shift();
    window.dispatchEvent(new CustomEvent('udosignature:conversion', { detail }));
  });
})();

// Loop the supplied artwork only while visible; visitors can stop every scene.
(() => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const scenes = [...document.querySelectorAll('[data-motion]')];
  function update(scene) { scene.dataset.running = String(scene.dataset.visible === 'true' && scene.dataset.paused !== 'true' && !document.hidden && !reduced.matches); }
  if (!scenes.length || !("IntersectionObserver" in window)) return;
  const observer = new IntersectionObserver(entries => entries.forEach(({target,isIntersecting}) => { target.dataset.visible=String(isIntersecting); update(target); }), {threshold:.08});
  scenes.forEach(scene => {
    const button=scene.querySelector('.motion-toggle'); button.hidden=false;
    scene.dataset.paused=String(reduced.matches);
    const label=()=>{const stopped=scene.dataset.paused==='true'||reduced.matches;button.disabled=reduced.matches;button.textContent=reduced.matches?'기기 설정으로 움직임 꺼짐':stopped?'움직임 재생':'움직임 멈추기';button.setAttribute('aria-pressed',String(stopped));};
    button.addEventListener('click',()=>{scene.dataset.paused=String(scene.dataset.paused!=='true');update(scene);label();});
    reduced.addEventListener('change',()=>{scene.dataset.paused=String(reduced.matches);update(scene);label();});
    observer.observe(scene);label();
  });
  document.addEventListener('visibilitychange',()=>scenes.forEach(update));
})();

// A native disclosure stays usable without JavaScript and starts closed on every page.
(() => {
 const guide=document.querySelector('.nav-guide');if(!guide)return;
 const summary=guide.querySelector('summary');
 window.addEventListener('pageshow',()=>{guide.open=false;});
 document.addEventListener('click',event=>{if(guide.open&&!guide.contains(event.target))guide.open=false;});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&guide.open){event.preventDefault();guide.open=false;summary.focus();}});
 guide.addEventListener('focusout',()=>{setTimeout(()=>{if(!guide.contains(document.activeElement))guide.open=false;},0);});
})();

// Keep a single primary booking action in view on mobile. The dock appears after the calculator.
(() => {
  const dock = document.querySelector('.mobile-cta');
  if (!dock || !('IntersectionObserver' in window)) return;
  const form = document.querySelector('.first-stop .picker');
  const buttons = [...document.querySelectorAll('header .book, main .book, footer')];
  const menu = document.querySelector('.mast');
  let y = 0;
  function update() {
    y=0;
    const height = window.innerHeight;
    const isNear = node=>{
      const r=node.getBoundingClientRect();
      return r.height>0 && r.bottom>0 && r.top<height-24;
    };
    dock.hidden = (form && form.getBoundingClientRect().bottom>0) || buttons.some(isNear) ||
      menu?.classList.contains('is-open') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  }
  function queue() {
    if (!y) y=requestAnimationFrame(update);
  }
  const observer = new IntersectionObserver(queue);
  for (const el of [...buttons,form,menu].filter(Boolean)) observer.observe(el);
  for (const event of ['pageshow','resize','scroll','focusin','focusout','click']) window.addEventListener(event,queue,{passive:true});
  update();
})();
