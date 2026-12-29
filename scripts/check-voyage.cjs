// Run with NODE_PATH pointing to the QA installation of jsdom.
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const read = file => readFileSync(join(__dirname,'..',file),'utf8');

function journey(reduced) {
  const {window:w} = new JSDOM('<button class="udo-motion"></button>' + read('src/location.html'), {runScripts:'outside-only',pretendToBeVisual:true});
  const task = new Map();
  let frame = 0, now = 0, dispose, change;
  const controller = new w.AbortController();
  w.udoPage = {signal:controller.signal, dispose:fn => {dispose=fn;}};
  w.matchMedia = () => ({matches:reduced});
  w.IntersectionObserver = class {
    constructor(fn) { change=ratio => fn([{isIntersecting:ratio>0,intersectionRatio:ratio}]); }
    observe() {}
    disconnect() {}
  };
  w.requestAnimationFrame = fn => { task.set(++frame,fn); return frame; };
  w.cancelAnimationFrame = id => task.delete(id);
  function advance(ms) {
    for (let n=0;n<ms;n+=50) {
      assert(task.size<=1);
      now+=50;
      const queue = [...task.values()];
      task.clear();
      queue.forEach(fn=>fn(now));
    }
  }
  const q = str => w.document.querySelector(str);
  const root = q('#voyage');
  assert.ok(root);
  assert.equal(q('#arrival, .meet-store, .store-photos, [data-copy="address"], [data-event="map_click"]'),null);
  assert.deepEqual([...root.querySelectorAll('[data-stage]')].map(step=>step.dataset.stage),['1','2','3','4']);
  for(const [step,pattern] of [[1,/성산항/],[2,/하우목동항/],[3,/10~15분/],[4,/1분/]]) {
    assert.match(q('[data-stage="'+step+'"]').textContent,pattern);
  }
  const stop = n => {
    assert.equal(root.dataset.stop,String(n));
    assert.equal(root.querySelector('[aria-pressed="true"]').dataset.stage,String(n));
  };
  w.eval(read('assets/voyage.js'));
  advance(25000);
  stop(1);
  change(1);
  if (reduced) {
    advance(25000);
    stop(1);
    assert.equal(task.size,0);
    q('[data-stage="3"]').click();
    stop(3);
  } else {
    advance(5100);
    stop(2);
    change(0);
    advance(17000);
    stop(2);
    change(1);
    advance(7800);
    stop(3);
    q('[data-transport]').click();
    advance(7000);
    stop(3);
    q('[data-transport]').click();
    advance(5600);
    stop(4);
    advance(5700);
    assert.equal(task.size,0);
    q('[data-replay]').click();
    stop(1);
    q('[data-stage="2"]').click();
    advance(20000);
    stop(2);
    assert.equal(task.size,0);
    q('[data-transport]').click();
    advance(7800);
    stop(3);
  }
  controller.abort();
  dispose();
  assert.equal(task.size,0);
  w.close();
}
journey(false);
journey(true);
console.log('Directions sequence, pause/replay, manual steps, offscreen pause, reduced motion and route cleanup passed.');
