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
    let paused=true, observe;
    const attempts=[];
    assert.equal(q('#reel-title').textContent,'굳이 예약해야 할까요??');
    assert.equal(q('.reel-listen'),null);
    const optedOut=mode==='save' || mode==='reduced';
    const blocked=mode==='blocked' || mode==='manual';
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
      attempts.push(film.muted);
      if(blocked && attempts.length<=(mode==='manual'?2:1))throw new w.DOMException('blocked','NotAllowedError');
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
    assert(!film.muted && !film.defaultMuted);
    observe(true);
    observe(true);
    await next();
    assert.deepEqual(attempts,optedOut?[]:blocked?[false,true]:[false]);
    assert.equal(film.muted,blocked);
    assert.equal(film.paused,optedOut || mode==='manual');
    if(mode==='manual') {
      observe(false);
      observe(true);
      await next();
      assert.equal(attempts.length,2,'No endless retry if even inline silent autoplay is blocked');
      q('.reel-toggle').click();
      assert(!film.muted);
    } else if(paused) q('.reel-toggle').click();
    assert(!paused);
    await next();
    if(mode==='blocked' && !tall) {
      film.currentTime=6;
      film.click();
      assert(!paused && !film.muted && film.currentTime===0,'Tap the silent picture to hear the whole film');
    }
    assert.match(new URL(film.src).search, /^[?]v=[0-9a-f]+$/);
    assert.equal(film.src.split('?')[0],'https://guide.udosignature.com/promo/why-book-'+layout+'.mp4');
    Object.defineProperty(film,'duration',{value:44});
    film.dispatchEvent(new w.Event('loadedmetadata'));
    assert.equal(q('.reel-time').textContent,'0:00 / 0:44');
    assert.equal(q('.reel-seek').max,'44');
    film.currentTime=17;
    Object.defineProperty(w.document,'hidden',{value:true,configurable:true});
    w.document.dispatchEvent(new w.Event('visibilitychange'));
    assert(paused);
    Object.defineProperty(w.document,'hidden',{value:false,configurable:true});
    w.document.dispatchEvent(new w.Event('visibilitychange'));
    assert(!paused);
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
    if(mode==='blocked' && tall) {
      assert(film.muted);
      q('.reel-seek').value='17';
      q('.reel-seek').dispatchEvent(new w.Event('input'));
      q('.reel-sound').click();
    } else {
      q('.reel-toggle').click();
    }
    assert.equal(film.currentTime,17);
    assert(!paused);
    if(tall){
      q('.reel-seek').value='18';
      q('.reel-seek').dispatchEvent(new w.Event('input'));
    }
    assert(!film.muted);
    film.currentTime=17;
    q('.reel-sound').click();
    assert(film.muted);
    observe(false);
    observe(true);
    await next();
    film.click();
    assert(paused && film.muted);
    film.click();
    assert(!paused && film.muted,'Do not undo a deliberate mute');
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
(async()=>{for(const mode of ['auto','reduced','save','blocked','manual'])for(const tall of [true,false])await check(mode,tall);
  console.log('Film: wide and tall, rotation, duration, sound-first autoplay, muted and manual retries, opt-outs, play intent, seeking, modal and sound OK');
})().catch(err=>{console.error(err);process.exitCode=1;});
