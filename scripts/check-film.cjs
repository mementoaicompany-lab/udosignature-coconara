// No network or real playback. Exercise the production markup and intent logic.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const read = p => fs.readFileSync(path.resolve(__dirname, '../docs', p), 'utf8');
const next = () => new Promise(resolve=>setImmediate(resolve));
async function check(mode) {
  const {window:w} = new JSDOM(read('index.html'), {
    url:'https://coconara.udosignature.com/', runScripts:'outside-only', pretendToBeVisual:true
  });
  try {
    const q = s => w.document.querySelector(s);
    const film=q('.coco-reel video'), motion=q('.udo-motion');
    let paused=true, starts=0, observe;
    w.matchMedia=()=>({matches:mode==='reduced'});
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
    assert.equal(film.getAttribute('src'), null);
    observe(true);
    await next();
    assert.equal(film.muted,true);
    assert.equal(film.paused,mode!=='auto');
    if(paused)q('.reel-toggle').click();
    assert(!paused);
    assert.equal(film.src,'https://guide.udosignature.com/promo/coconara.mp4');
    film.currentTime=17;
    observe(false);
    assert(paused);
    observe(true);
    assert(!paused);
    assert.equal(film.currentTime,17);
    q('.reel-toggle').click();
    assert(paused);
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
    q('.reel-sound').click();
    assert(!film.muted);
    const dialog=q('dialog');
    dialog.setAttribute('open','');
    await next();
    assert(paused);
    dialog.removeAttribute('open');
    await next();
    assert(!paused && !film.muted && film.currentTime===17);
  } finally {w.close();}
}
(async()=>{for(const mode of ['auto','reduced','save','blocked'])await check(mode);
  console.log('Film: autoplay, opt-outs, play intent, seeking, modal and sound OK');
})().catch(err=>{console.error(err);process.exitCode=1;});
