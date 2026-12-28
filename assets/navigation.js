// Keep the local navigation separate from the shared island banner.
(() => {
  const page = document.body.dataset.page;
  const menu = document.querySelector('#fleet-nav');
  if (!menu) return;
  const events = {signal: window.udoPage?.signal};
  function closeMenu() {
    menu.open = false;
  }
  document.addEventListener('click', e => {
    if (!menu.contains(e.target) || e.target.closest('a')) closeMenu();
  }, events);
  menu.addEventListener('keydown', e => {
    if (menu.open && e.key === 'Escape') {
      closeMenu();
      menu.querySelector('summary').focus();
    }
  });
  menu.addEventListener('focusout', e => {
    if (e.relatedTarget && !menu.contains(e.relatedTarget)) closeMenu();
  });
  const reflect = () => {
    closeMenu();
    const hash = location.hash;
    if (page === 'home') {
      const target = hash.startsWith('#selection') ? '#selection'
        : ['#vehicles','#party','#fami','#open','#coco'].includes(hash) ? '#vehicles' : '';
      menu.classList.toggle('here',target === '#vehicles');
      for (const a of document.querySelectorAll('#site-nav a')) {
        if (a.getAttribute('href') === '/' + target) a.setAttribute('aria-current',target ? 'location' : 'page');
        else a.removeAttribute('aria-current');
      }
    }
    const guide = document.getElementById('guide-sections');
    if (!guide) return;
    let section = '';
    if (page === 'customer-guide/') {
      if (hash.startsWith('#lesson-') || hash === '#training') section='#training';
      else if (['#pickup','#safety'].includes(hash)) section='#pickup';
      else if (hash==='#conditions' || hash==='#refund') section='#conditions';
    }
    for (const a of guide.querySelectorAll('a')) {
      if (a.getAttribute('href') === '/' + page + section) a.setAttribute('aria-current', section ? 'location' : 'page');
      else a.removeAttribute('aria-current');
    }
  };
  window.addEventListener('hashchange', reflect, events);
  window.addEventListener('coco:section', reflect, events);
  window.addEventListener('pageshow', reflect, events);
  reflect();

  const gallery = document.getElementById('coast-gallery');
  if (!gallery?.showModal) return; // Links still open the large originals.
  const view = gallery.querySelector('img');
  const photos = [...document.querySelectorAll('.coast-model .enlarge')];
  const [close,prev,next] = gallery.querySelectorAll('button');
  let current=0;
  function show(index) {
    current = (index + photos.length) % photos.length;
    const photo = photos[current];
    view.src = photo.href;
    view.alt = photo.querySelector('img').alt;
    gallery.querySelector('strong').textContent =
      photo.parentElement.querySelector('h2').textContent.trim() + '  ·  ' + (current+1) + ' / ' + photos.length;
  }
  photos.forEach((photo,i) => {
    photo.setAttribute('aria-haspopup','dialog');
    photo.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      show(i);
      gallery.showModal();
    });
  });
  close.onclick = () => gallery.close();
  next.onclick = () => show(current+1);
  prev.onclick = () => show(current-1);
  gallery.addEventListener('click',e => { if (e.target === gallery) gallery.close(); });
  gallery.addEventListener('keydown',e => {
    if (e.key==='ArrowRight') next.click();
    if (e.key==='ArrowLeft') prev.click();
  });
  let start;
  view.addEventListener('pointerdown',e => { if(e.isPrimary) start = e.clientX; });
  view.addEventListener('pointerup',e => {
    if(!e.isPrimary || start==null) return;
    if(Math.abs(e.clientX-start)>42) show(current+(e.clientX<start?1:-1));
    start=null;
  });
  view.addEventListener('pointercancel',()=>{ start=null; });
})();
