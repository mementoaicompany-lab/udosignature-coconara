// Run after build.py with the same jsdom environment as check-booking.cjs.
'use strict';
const assert = require('node:assert/strict');
const {page,close} = require('./check-booking.cjs');
const hash = '#desk-preview=2027-01-21,2,0,3';
const raw = JSON.stringify([{day:'2027-02-20',quantities:{coco:1}}]);
const route = (w,to) => {
  const oldURL = w.location.href;
  w.history.pushState(null,'','/reservation/'+to);
  w.dispatchEvent(new w.HashChangeEvent('hashchange',{oldURL,newURL:w.location.href}));
};
async function run() {
  const {w,d,q,click,change,saved,tool,time} = page({hash,raw});
  assert.ok(!q('#desk-preview').hidden);
  assert.match(q('#desk-preview').textContent,/실제 재고와 무관합니다/);
  assert.match(q('#desk-date').textContent,/2027년 1월 21일/);
  assert.equal(q('#desk-preview a').getAttribute('href'),'/reservation/');
  assert.equal(q('#booking-grid [aria-pressed=true]').dataset.day,'2027-01-21');
  assert.equal(d.querySelectorAll('#booking-grid button:enabled').length,1);
  const selected = q('#booking-grid [aria-pressed=true]');
  selected.dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
  selected.click();
  assert.equal(d.querySelectorAll('#booking-grid button:enabled').length,1);
  assert.ok(q('#booking-prev').disabled && q('#booking-next').disabled && q('#booking-reset').hidden);
  assert.match(q('#fami .desk-stock').textContent,/매진/);
  assert.equal(d.querySelectorAll('#fami :enabled').length,0);
  assert.equal(q('#coco .desk-stock').textContent,'잔여 2대');
  assert.equal(q('#open .desk-stock').textContent,'잔여 3대');
  assert.equal(q('#units-coco').max,'2');
  assert.equal(q('#units-open').max,'3');
  change('#units-coco','3');
  assert.ok(q('#booking-reserve').disabled);
  change('#units-coco','2');
  assert.ok(q('#coco [data-step="1"]').disabled);
  change('#units-open','3');
  assert.match(q('#booking-count').textContent,/총 5대/);
  assert.ok(q('#basket-add').hidden && q('#basket-open').disabled);
  assert.equal(q('#booking-reserve').disabled,false);
  change('#booking-ferry-time','10:15');
  click('#booking-reserve');
  assert.ok(q('#booking-review').open);
  assert.match(q('#review-cars').textContent,/코코 2대/);
  assert.match(q('#review-ferry').textContent,/10:15/);
  assert.ok(!q('#desk-review-note').hidden && q('#review-note').hidden);
  assert.ok(q('#review-add').hidden && q('#review-add').disabled);
  click('#review-add');
  click('#basket-add');
  click('#basket-open');
  assert.ok(!q('#rental-basket').open);
  assert.equal(saved(),raw);
  assert.equal(w.location.hash,hash);
  await assert.rejects(tool.execute({day:'2027-01-21',quantities:{fami:1}}));
  click('#review-terms');
  assert.equal(w.location.hash,hash);
  route(w,'#desk-preview=2027-01-22,0,0,0');
  assert.ok(q('#booking-reserve').disabled);
  assert.match(q('#booking-error').textContent,/매진/);
  route(w,'#desk-preview=2027-01-22,999,1,0');
  assert.equal(q('#units-coco').max,'99');
  assert.match(q('#coco .desk-stock').textContent,/999대/);
  route(w,'');
  assert.ok(q('#desk-preview').hidden && !q('#basket-open').disabled && !q('#basket-add').hidden);
  assert.equal(q('#booking-ferry-time').value,'');
  assert.equal(q('#units-coco').value,'0');
  assert.equal(q('#units-fami').value,'1');
  assert.equal(q('#booking-grid [aria-pressed=true]').dataset.day,'2026-12-21');
  assert.ok(!q('#booking-next').disabled && !q('#booking-reset').hidden);
  change('#booking-ferry-time','09:10');
  route(w,hash);
  assert.equal(q('#booking-ferry-time').value,'');
  change('#booking-ferry-time','15:20');
  route(w,'#fleet~2027-01-23~4~0~5');
  assert.equal(q('#booking-ferry-time').value,'09:10');
  assert.equal(q('#units-fami').value,'4');
  assert.equal(q('#units-coco').value,'5');
  assert.equal(q('#units-open').max,'99');
  assert.ok(q('#desk-preview').hidden);
  for (const suffix of ['2027-02-29,1,2,3','2027-01-21,1,2,1000','2027-01-21,1,2,-1',
    '2027-01-21,1,2,0.5','2027-01-21,1,2,3,4','2027-01-21,1,2,3%3Cimg%3E']) {
    route(w,'#desk-preview='+suffix);
    assert.ok(q('#desk-preview').hidden);
  }
  for (const day of ['2026-12-18','2026-12-20']) {
    route(w,'#desk-preview='+day+',1,2,3');
    assert.equal(d.querySelectorAll('#booking-grid button:enabled').length,0);
    assert.equal(d.querySelectorAll('#booking-options input:enabled').length,0);
    assert.ok(q('#booking-reserve').disabled);
  }
  route(w,hash);
  click('#booking-boarding button');
  click('#booking-reserve');
  assert.ok(q('#booking-review').open);
  time('2027-01-21T15:00:00Z');
  assert.ok(!q('#booking-review').open && q('#booking-reserve').disabled);
  assert.equal(saved(),raw);
  console.log('Desk preview OK · date lock, remaining units, review only, cart isolation, fragment changes, KST');
}
run().finally(close).catch(error => {console.error(error); process.exitCode=1;});
