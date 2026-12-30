// No network or real playback. Exercise the production markup and intent logic.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const read = p => fs.readFileSync(path.resolve(__dirname, '../docs', p), 'utf8');
const next = () => new Promise(resolve=>setImmediate(resolve));
async function check(mode,tall) {
  const {window:w} = new JSDOM(read('index.html'), {
    url:'https://coconara.udosignature.com/', runScripts:'outside-only', pretendToBeVisual:true
  });
  try {
    const q = s => w.document.querySelector(s);
    const film=q('.coco-reel video'), motion=q('.udo-motion');
    let paused=true, starts=0, observe;
    const portrait = new w.EventTarget();
    portrait.matches=tall;
    w.matchMedia=query=>query.includes('orientation:portrait')?portrait:{matches:mode==='reduced'};
    function rotate(){
      portrait.matches=!portrait.matches;
      portrait.dispatchEvent(new w.Event('change'));
      film.currentTime=0;
      film.dispatchEvent(new w.Event('loadedmetadata'));
    }
    Object.defineProperty(w.navigator, 'connection', {value:{saveData:mode==='save'}});
    w.IntersectionObserver = class {
      constructor(cb){this.cb=cb;}
      observe(node){if(node===q('.coco-reel')) observe = visible=>this.cb([{isIntersecting:visible}]);}
      disconnect(){}
    };
    Object.defineProperty(film,'paused',{get:()=>paused});
    film.play=async()=>{
      if(mode==='blocked' && starts++===0)throw new w.DOMException('blocked','NotAllowedError');
      paused=false;
      film.dispatchEvent(new w.Event('play'));
      film.dispatchEvent(new w.Event('playing'));
    };
    film.pause=()=>{paused=true;film.dispatchEvent(new w.Event('pause'));};
    w.eval(read('assets/drive.js'));
    const layout=tall?'tall':'wide';
    assert(film.poster.includes('/assets/why-book-'+layout+'.webp?v='));
    assert.equal(q('.reel-time').textContent,'0:00 / 0:39');
    assert.equal(film.getAttribute('src'), null);
    observe(true);
    await next();
    assert.equal(film.muted,true);
    assert.equal(film.paused,mode!=='auto');
    if(paused)q('.reel-toggle').click();
    assert(!paused);
    assert.match(new URL(film.src).search, /^[?]v=[0-9a-f]+$/);
    assert.equal(film.src.split('?')[0],'https://guide.udosignature.com/promo/why-book-'+layout+'.mp4');
    Object.defineProperty(film,'duration',{value:44});
    film.dispatchEvent(new w.Event('loadedmetadata'));
    assert.equal(q('.reel-time').textContent,'0:00 / 0:44');
    assert.equal(q('.reel-seek').max,'44');
    film.currentTime=17;
    observe(false);
    assert(paused);
    observe(true);
    assert(!paused);
    assert.equal(film.currentTime,17);
    q('.reel-toggle').click();
    assert(paused);
    rotate();
    assert(film.src.split('?')[0].endsWith(tall?'why-book-wide.mp4':'why-book-tall.mp4'));
    assert(paused && film.currentTime===17);
    rotate();
    motion.classList.add('udo-start');
    await next();
    motion.classList.remove('udo-start');
    await next();
    observe(false);
    observe(true);
    assert(paused,'banner changes must respect manual pause');
    q('.reel-toggle').click();
    assert.equal(film.currentTime,17);
    assert(!paused);
    if(tall){
      q('.reel-seek').value='18';
      q('.reel-seek').dispatchEvent(new w.Event('input'));
    }
    q('.reel-sound').click();
    assert(!film.muted);
    assert.equal(film.currentTime,tall?18:0,'Start narration at zero unless the visitor has scrubbed');
    film.currentTime=17;
    q('.reel-sound').click();
    assert(film.muted);
    q('.reel-sound').click();
    assert(!film.muted && film.currentTime===17);
    const dialog=q('dialog');
    dialog.setAttribute('open','');
    await next();
    assert(paused);
    dialog.removeAttribute('open');
    await next();
    assert(!paused && !film.muted && film.currentTime===17);
  } finally {w.close();}
}
(async()=>{for(const mode of ['auto','reduced','save','blocked'])for(const tall of [true,false])await check(mode,tall);
  console.log('Film: wide and tall, rotation, duration, autoplay, opt-outs, play intent, seeking, modal and sound OK');
})().catch(err=>{console.error(err);process.exitCode=1;});
