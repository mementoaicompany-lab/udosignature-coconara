// Test five dialog films and the booking film without contacting the guide or playing audio.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM}=require('jsdom');
const read=file=>fs.readFileSync(__dirname+'/../docs/'+file,'utf8');
function test(route,today){
  const {window:w}=new JSDOM(read(route+'index.html'),{
    url:'https://coconara.udosignature.com/'+route,pretendToBeVisual:true,runScripts:'outside-only'
  });
  const d=w.document,q=s=>d.querySelector(s),click=s=>q(s).click();
  const errors=[],cleanups=[];
  w.udoPage={dispose(fn){cleanups.push(fn);}};
  w.addEventListener('error',e=>errors.push(e.message));
  w.Date.now=()=>Date.parse(today);
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
  w.HTMLMediaElement.prototype.pause=w.HTMLMediaElement.prototype.load=()=>{};
  let plays=0;
  w.HTMLMediaElement.prototype.play=async()=>{plays++};
  w.matchMedia=()=>({matches:true});
  try {
    for(const script of ['basket','rental','drive','navigation'])w.eval(read('assets/'+script+'.js'));
    assert.equal(plays,0);
    const cinema=q('#cinema'),video=q('#cinema video');
    assert(!video.hasAttribute('src'));
    for(const link of d.querySelectorAll('a[data-cinema]')){
      link.click();
      assert(cinema.open);
      assert.equal(video.src,link.href);
      if (route==='training/') {
        const model = link.closest('article').id.slice(7);
        assert.ok(video.poster.endsWith('/assets/lesson-'+model+'.webp'));
        assert.ok(link.querySelector('.coastal-road .ride-frame img'));
      }
      assert.equal(q('#cinema-title').textContent,link.dataset.cinema);
      click('#cinema button');
      assert(!cinema.open);
      assert(!video.hasAttribute('src'));
    }
    assert.equal(plays,route ? 3 : 2);
    if (!route) {
      assert.equal(q('.port-band, [data-ferry], [data-port-notice], .line-pick, .coast-notes'),null);
      assert.equal(q('.coast-model a[href^="/reservation/"]'),null);
      assert.equal(q('#coast-gallery .coast-controls span, .day-heading a'),null);
      const film = q('.coco-reel video');
      assert(film.paused && !film.getAttribute('src')); // Motion reduction defers playback.
      assert.equal(q('.reel-book').getAttribute('href'),'/reservation/');
      assert.equal(q('.reel-more a').href,'https://guide.udosignature.com/promo/coconara.mp4');
      assert.equal(q('.reel-more a[href="/assets/why-book-credits.txt"]').textContent,'영상 출처');
      assert(read('assets/why-book-credits.txt').trim(),'Film credits should be included in the published assets');
      click('.reel-toggle');
      assert(!film.muted,'A manual start should include the narration');
      assert.equal(new URL(film.src).pathname,'/promo/why-book-tall.mp4');
      assert.equal(plays,3);
    }
    if(!route){
      function scene(model) {
        assert.equal(q('.boardwalk').dataset.ride,model);
        assert.equal(q('[data-driving]').dataset.car,model);
        assert.equal(d.querySelectorAll('[data-driving]').length,1);
        assert.equal(q('[data-pick][aria-pressed=true]').dataset.pick,model);
        assert.equal(q('[data-spec]:not([hidden])').dataset.spec,model);
        assert.equal(q('.boardwalk .start-actions, .boardwalk .board-foot'),null);
        assert.equal(q('[data-spec]:not([hidden]) a').dataset.vehicle,model);
      }
      function swipe(dx,dy) {
        const target=q('.board-scene');
        target.setPointerCapture=()=>{}; // jsdom has no hardware pointer to capture.
        const emit=(type,clientX,clientY)=>{
          const e=new w.MouseEvent(type,{clientX,clientY});
          Object.defineProperty(e,'isPrimary',{value:true});
          target.dispatchEvent(e);
        };
        emit('pointerdown',100,100);
        emit('pointerup',100+dx,100+dy);
      }
      scene('fami');
      click('.board-switch button:last-child');scene('open');
      click('[data-pick="coco"]');scene('coco');
      assert.equal(q('[data-spec="coco"] strong').hidden,today.startsWith('2027'));
      q('[data-pick="coco"]').dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight'}));
      scene('fami');
      assert.equal(d.activeElement,q('[data-pick="fami"]'));
      click('.board-switch button:first-child');scene('coco');
      swipe(-60,130);scene('coco');
      swipe(-60,1);scene('fami');
      swipe(70,0);scene('coco');
      assert.equal(q('#coco .limited').hidden,today.startsWith('2027'));
      assert.equal(q('#fami .limited').hidden,false);
      assert.equal(d.querySelectorAll('.coast-model').length,3);
      for(const model of ['fami','open','coco']){
        const detail = q('#'+model+' a[data-vehicle="'+model+'"]');
        assert.equal(detail.getAttribute('href'), model==='coco'?'/udo-scooter/':'/udo-electric-car/#'+model);
        assert.ok(q('#'+model+' .coast-price').textContent.includes('정상가'));
        click('#'+model+' .enlarge');
        assert(q('#coast-gallery').open);
        assert.equal(q('#coast-gallery img').src,q('#'+model+' .enlarge').href);
        click('#coast-gallery button');
      }
      click('#coco .enlarge');
      q('#coast-gallery').dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight'}));
      assert.equal(q('#coast-gallery img').src,q('#fami .enlarge').href);
    }
    assert.deepEqual(errors,[]);
  } finally {
    for (const dispose of cleanups.reverse()) dispose();
    w.close();
  }
}
test('','2026-12-28T15:20:00Z');
test('','2027-02-28T15:00:00Z');
test('training/','2026-12-28T15:20:00Z');
console.log('PASS: vehicle selection, swipe, keys, homepage, gallery, model links, discount expiry and inline promotion and five on-demand videos');
