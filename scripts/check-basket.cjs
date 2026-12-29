// Run against generated pages, sharing the local-only environment of check-booking.
'use strict';
const assert=require('node:assert/strict');
const {page,close,key}=require('./check-booking.cjs');
try{
  const {w,q,click,change,count,saved,time}=page({hash:'#fleet~2027-02-28~1~0~1'});
  assert.equal(count(),0);
  click('#basket-open');
  assert.equal(q('#basket-blank').hidden,false);
  q('#basket-more').addEventListener('click',e=>e.preventDefault());
  click('#basket-more');
  assert.equal(q('#rental-basket').open,false);
  click('#basket-add');
  assert.equal(count(),1);
  assert.deepEqual(JSON.parse(saved()),[{day:'2027-02-28',quantities:{fami:1,coco:1}}]);
  assert.equal(q('#basket-base').textContent,'70,000원');
  assert.equal(q('#basket-sale').textContent,'50,000원');
  assert.match(q('#basket-lines').textContent,/파미 1대 \+ 코코 1대/);
  const dismiss='#rental-basket .sheet-close';
  click('.basket-edit');click(dismiss);click('#basket-add');
  assert.equal(count(),1);
  assert.match(q('#basket-notice').textContent,/이미/);
  click(dismiss);click('#booking-next');click('[data-day="2027-03-01"]');click('#basket-add');
  assert.equal(q('#rental-basket').open,true);
  assert.equal(q('#basket-base').textContent,'140,000원');
  assert.equal(q('#basket-sale').textContent,'110,000원');
  assert.equal(count(),2);
  click('.basket-edit');
  const save='.basket-fields~.basket-buttons button:last-child';
  for(const day of ['2026-12-18','2026-12-20','2027-02-28']){
    change('.basket-fields input',day);
    assert.equal(q(save).disabled,true);
  }
  const fami='.basket-fields input[type=number]';
  const coco='.basket-fields label:last-child input';
  change(fami,'0');
  for (const n of ['0','-1','1.3','101']){
    change(coco,n);
    assert.ok(q(save).disabled);
  }
  change(coco,'1');click(save);
  assert.deepEqual(JSON.parse(saved())[0],{day:'2027-02-28',quantities:{coco:1}});
  assert.equal(q('#basket-sale').textContent,'70,000원');
  click('.basket-edit');change('.basket-fields input','2027-04-01');
  click('.basket-fields~.basket-buttons button:first-child');
  assert.equal(q('#basket-sale').textContent,'70,000원');
  for(const route of ['','training/','location/','customer-guide/','udo-scooter/','udo-electric-car/','udo-ferry/','refund/','privacy/','faq/']){
    const p=page({route,raw:saved()});
    assert.equal(p.count(),2);
    p.click('#basket-open');
    assert.equal(p.q('#basket-sale').textContent,'70,000원');
    p.click('.basket-buttons button:last-child');
    assert.equal(p.count(),1);
    p.click('.basket-buttons button:last-child');
    assert.equal(p.count(),0);
    assert.equal(p.q('#basket-blank').hidden,false);
  }
  time('2027-02-28T15:00:01Z');
  assert.ok(q('#basket-cost').hidden);
  assert.equal(q('#basket-invalid').hidden,false);
  assert.equal(q('#basket-base').textContent,'0원');
  click('.basket-edit');change('.basket-fields input','2027-03-05');click(save);
  assert.equal(q('#basket-base').textContent,'30,000원');
  assert.equal(q('#basket-discount').hidden,true);
  w.localStorage.removeItem(key);
  w.dispatchEvent(new w.StorageEvent('storage',{key}));
  assert.equal(count(),0);
  const legacy={day:'2026-12-23',guests:3,model:'open',price:-42};
  const fresh={day:legacy.day,quantities:{open:1,coco:1}};
  const bad=[legacy,fresh,{...fresh,day:'2026-02-31'},{...legacy,guests:'3'},
    {...legacy,model:'<div>'},{...fresh,quantities:{coco:'1'}},{...fresh,quantities:{fami:-1}},null];
  const repaired=page({raw:JSON.stringify(bad)});
  assert.equal(repaired.count(),1);repaired.click('#basket-add');
  assert.deepEqual(JSON.parse(repaired.saved())[1],fresh);
  for(const mode of ['normal','blocked','full']){
    const p=page({mode,raw:'malformed data'});
    assert.equal(p.count(),0);p.click('#basket-add');
    assert.equal(p.count(),1);
    if(mode!=='normal')assert.match(p.q('#basket-storage').textContent,/저장할 수 없어/);
    p.click('.basket-buttons button:last-child');
    assert.equal(p.count(),0);
  }
  console.log('Rental basket OK · edits, duplicate prevention, legacy migration, storage fallback, 11 routes');
}finally{close();}
