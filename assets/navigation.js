/* Highlight the current local section without changing the shared island banner. */
(() => {
  if (document.body.dataset.page !== 'home') return;
  const links = document.querySelectorAll('#site-nav a');
  const reflect = () => {
    const target = location.hash.startsWith('#selection') ? '#selection'
      : ['#vehicles','#fami','#open','#coco'].includes(location.hash) ? '#vehicles' : '';
    for (const a of links) {
      if (a.getAttribute('href') === '/' + target) a.setAttribute('aria-current',target ? 'location' : 'page');
      else a.removeAttribute('aria-current');
    }
  };
  window.addEventListener('hashchange',reflect);
  reflect();
})();
