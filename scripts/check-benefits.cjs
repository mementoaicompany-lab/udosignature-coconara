// Exercise both sets of home clips. No media requests or real playback.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const read = path => fs.readFileSync(__dirname+'/../'+path,'utf8');
const home = read('docs/index.html');
const next = () => new Promise(resolve=>setImmediate(resolve));
async function run(group, keys, prefix) {
  const section=home.match(new RegExp('<section [^>]*id="'+group+'"[^>]*>[\\s\\S]*?</section>'))[0];
  const {window:w} = new JSDOM('<button class="udo-motion"></button><dialog></dialog>'+section,
     {url:'https://coconara.udosignature.com/',pretendToBeVisual:true,runScripts:'outside-only'});
  const d=w.document, reduced=new w.EventTarget(), motion=d.querySelector('.udo-motion');
  const connection=new w.EventTarget();
  Object.defineProperty(w.navigator,'connection',{value:connection});
  w.matchMedia=()=>reduced;
  const observers=new Map();
  w.IntersectionObserver=class {
    constructor(cb){this.cb=cb;}
    observe(target){observers.set(target,this);}
    disconnect(){for(const [target,o] of observers)if(o===this)observers.delete(target);}
  };
  const show=(target,isIntersecting)=>observers.get(target).cb([{target,isIntersecting}]);
  try {
    for (const secondVisit of [false,true]) {
      const ac=new w.AbortController(), clean=[];
      w.udoPage={signal:ac.signal,dispose:fn=>clean.push(fn)};
      if(secondVisit)d.getElementById(group).outerHTML=section;
      const toggle=d.querySelector('.ticket-toggle'), clips=[...d.querySelectorAll('video')];
      assert.equal(d.querySelectorAll('.ticket-toggle').length,1);
      assert.equal(d.getElementById(toggle.getAttribute('aria-controls')).querySelectorAll('video').length,3);
      assert.deepEqual(clips.map(c=>c.dataset.src),keys.map(k=>prefix+k+'.mp4'));
      if(group==='benefits')assert.equal(d.querySelectorAll('.ticket-ink strong').length,3);
      else for(const clip of clips){
        const key=clip.closest('article').id;
        assert.equal(clip.getAttribute('poster'),prefix+key+'.webp');
        assert.equal(clip.parentElement.getAttribute('href'),'/assets/coast-'+key+'-1600.webp');
        for(const url of [clip.dataset.src,clip.getAttribute('poster')])assert(fs.existsSync(__dirname+'/../docs'+url));
      }
      let blocked=secondVisit;
      for(const clip of clips) {
        assert(clip.previousElementSibling.alt && clip.loop && clip.playsInline && !clip.controls && clip.preload==='none');
        let paused=true;
        Object.defineProperty(clip,'paused',{get:()=>paused});
        clip.play=async()=>{
          if(blocked)throw new w.DOMException('blocked','NotAllowedError');
          paused=false;clip.dispatchEvent(new w.Event('playing'));
        };
        clip.pause=()=>{paused=true;};
        clip.load=()=>{};
      }
      const [first,second,last]=clips;
      reduced.matches=true;
      w.eval(read('assets/drive.js'));
      show(first,true);
      assert(toggle.hidden && clips.every(c=>c.muted && !c.hasAttribute('src')));
      assert(clips.every(c=>!c.classList.contains('preview')));
      reduced.matches=false;reduced.dispatchEvent(new w.Event('change'));
      await next();
      assert(!toggle.hidden);
      if(blocked){
        assert(first.paused && toggle.getAttribute('aria-label').endsWith('재생'));
        blocked=false;toggle.click();
      }
      assert(!first.paused && !second.hasAttribute('src') && !last.hasAttribute('src'));
      assert(first.classList.contains('ready'));
      if(group==='vehicles')assert(clips.every(c=>c.classList.contains('preview')));
      show(second,true);show(first,false);
      assert(first.paused && !second.paused);
      toggle.click();show(first,true);
      assert(clips.every(c=>c.paused));
      motion.classList.add('udo-start');await next();
      motion.classList.remove('udo-start');await next();
      assert(clips.every(c=>c.paused));
      toggle.click();
      assert(!first.paused && !second.paused);
      d.querySelector('dialog').open=true;await next();
      assert(clips.every(c=>c.paused));
      d.querySelector('dialog').open=false;await next();
      connection.saveData=true;connection.dispatchEvent(new w.Event('change'));
      assert(toggle.hidden && clips.every(c=>c.paused&&!c.classList.contains('ready')));
      connection.saveData=false;connection.dispatchEvent(new w.Event('change'));
      second.dispatchEvent(new w.Event('error'));
      assert(!first.paused && second.paused && !second.matches('.ready,.preview'));
      show(last,true);assert(!last.paused);
      ac.abort();clean.reverse().forEach(fn=>fn());
      assert.equal(observers.size,0);
      assert(clips.every(c=>c.paused && !c.hasAttribute('src')));
    }
  } finally {w.close();}
}
Promise.all([run('benefits',['peanut','winds','park'],'/assets/visit/bonus-'),
  run('vehicles',['coco','fami','open'],'/assets/comparison-')])
.then(()=>console.log('Benefit and vehicle clips OK · viewport, settings, pause, blocked autoplay, failed clip, SPA cleanup and re-entry'))
.catch(err=>{console.error(err);process.exitCode=1;});
