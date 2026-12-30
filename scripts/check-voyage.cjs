// Run with NODE_PATH pointing to the QA installation of jsdom.
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const read = file => readFileSync(join(__dirname,'..',file),'utf8');

async function journey({reduce=false, block=false, noObserver=false}={}) {
  const {window:w} = new JSDOM('<button class="udo-motion"></button><dialog></dialog>' + read('src/location.html'),
    {runScripts:'outside-only',pretendToBeVisual:true});
  const q = str => w.document.querySelector(str);
  const root = q('#voyage'), video = q('.vj-stage video');
  const steps = [...root.querySelectorAll('[data-stage]')], labels = [...root.querySelectorAll('.vj-caption')];
  assert.equal(q('#arrival, .meet-store, .store-photos, [data-copy="address"], [data-event="map_click"]'),null);
  assert.equal(q('.vj-stage svg, .vj-controls, [data-replay], [data-transport], video[controls]'),null);
  assert.equal(q('video[muted][loop][playsinline][src="/assets/harbor.mp4"]'),video);
  assert.deepEqual(steps.map(step=>step.dataset.stage),['1','2','3','4']);
  assert.deepEqual(labels.map(label=>label.textContent),['성산항 매표소','하우목동항 가는 배가 맞나요?','우도까지 10~15분','코코나라까지 도보 1분']);
  [/성산항/,/하우목동항/,/10~15분/,/1분/].forEach((pattern,i)=>assert.match(steps[i].textContent,pattern));
  assert.equal(q('.vj-question'),labels[1]);
  assert.ok(steps[1].textContent.includes(labels[1].textContent));
  assert.match(steps[1].textContent,/선원에게/);
  function stop(n) {
    assert.equal(root.dataset.stop,String(n));
    assert.deepEqual(steps.map(step=>step.getAttribute('aria-pressed')),steps.map((_,i)=>String(i===n-1)));
    assert.deepEqual(labels.map(label=>label.hasAttribute('data-current')),labels.map((_,i)=>i===n-1));
  }
  const controller = new w.AbortController();
  let dispose, change, disconnected = false;
  w.udoPage = {signal:controller.signal, dispose:fn=>{dispose=fn;}};
  const query = new w.EventTarget();
  query.matches = reduce;
  w.matchMedia = () => query;
  if (!noObserver) w.IntersectionObserver = class {
    constructor(fn) { change=visible=>fn([{isIntersecting:visible}]); }
    observe(target) { assert.equal(target,q('.vj-stage')); }
    disconnect() { disconnected=true; }
  };
  const fire = (target,event) => target.dispatchEvent(new w.Event(event));
  const tick = time => { video.currentTime=time; fire(video,'timeupdate'); };
  let plays=0;
  Object.defineProperties(video,{
    paused:{writable:true,value:true},readyState:{writable:true,value:0},error:{writable:true,value:null}
  });
  video.play = async () => {
    plays++;
    assert.ok(video.muted);
    if (block) throw new w.DOMException('No autoplay','NotAllowedError');
    video.paused=false;
    fire(video,'playing');
  };
  video.pause = () => { video.paused=true; fire(video,'pause'); };
  video.load = () => { assert.ok(!video.hasAttribute('src')); };
  function playing(on) {
    assert.equal(!video.paused,on);
    assert.equal(root.hasAttribute('data-playing'),on);
  }
  w.eval(read('assets/voyage.js'));
  stop(1);
  if (!noObserver) {
    assert.equal(plays,0);
    change(true);
  }
  if (reduce || block) {
    await Promise.resolve();
    playing(false);
    steps[2].click();
    await Promise.resolve();
    stop(3);
    playing(false);
    steps[1].click();
    stop(2);
    playing(false);
    if (reduce) assert.equal(plays,0);
  } else {
    playing(true);
    steps[2].click();
    stop(3);
    // Selection before MP4 metadata arrives must survive loading.
    video.readyState=4;
    fire(video,'loadedmetadata');
    assert.equal(video.currentTime,8);
    tick(12); stop(4);
    tick(0); stop(1);
    tick(3.99); stop(1);
    tick(4); stop(2);
    assert.equal(root.hasAttribute('data-departing'),false);
    tick(7.1); stop(2);
    assert.equal(root.hasAttribute('data-departing'),true);
    steps[1].click();
    assert.equal(root.hasAttribute('data-departing'),false);
    for (const index of [0,3,1,2]) {
      steps[index].click();
      assert.equal(video.currentTime,index*4);
      stop(index+1);
      playing(true);
    }
    change(false);
    playing(false);
    change(true);
    playing(true);
    q('.udo-motion').classList.add('udo-start');
    await Promise.resolve();
    playing(false);
    steps[3].click();
    stop(4);
    playing(false);
    q('.udo-motion').classList.remove('udo-start');
    await Promise.resolve();
    playing(true);
    assert.equal(video.currentTime,12);
    query.matches=true;
    fire(query,'change');
    playing(false);
    query.matches=false;
    fire(query,'change');
    playing(true);
    q('dialog').open=true;
    await Promise.resolve();
    playing(false);
    q('dialog').open=false;
    await Promise.resolve();
    playing(true);
    fire(w,'pagehide');
    playing(false);
    fire(w,'pageshow');
    playing(true);
    video.error={code:4};
    fire(video,'error');
    assert.equal(root.hasAttribute('data-playing'),false);
    steps[1].click();
    stop(2);
    playing(false);
  }
  controller.abort();
  dispose();
  assert.ok(noObserver || disconnected);
  assert.equal(video.paused,true);
  assert.equal(video.hasAttribute('src'),false);
  w.close();
}
(async()=>{
  await journey();
  await journey({reduce:true});
  await journey({block:true,noObserver:true});
  console.log('Voyage loop, seeking, stills, motion settings, autoplay fallback and route cleanup passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
