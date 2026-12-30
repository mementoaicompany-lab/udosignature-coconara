// Run against generated pages, sharing the local-only environment of check-booking.
'use strict';
const assert=require('node:assert/strict');
const {page,close,key,checkBoarding}=require('./check-booking.cjs');
try{
  const {w,q,click,change,count,saved,time}=page({hash:'#fleet~2027-02-28~1~0~1'});
  assert.equal(count(),0);
  click('#basket-open');
  assert.equal(q('#basket-blank').hidden,false);
  q('#basket-more').addEventListener('click',e=>e.preventDefault());
  click('#basket-more');
  assert.equal(q('#rental-basket').open,false);
  click('#basket-add');
  assert.equal(count(),0);
  assert.equal(q('#booking-boarding-error').hidden,false);
  change('#booking-ferry-time','10:30');
  click('#basket-add');
  assert.equal(count(),1);
  assert.deepEqual(JSON.parse(saved()),[{day:'2027-02-28',quantities:{fami:1,coco:1},ferryTime:'10:30'}]);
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
  assert.deepEqual(JSON.parse(saved())[0],{day:'2027-02-28',quantities:{coco:1},ferryTime:'10:30'});
  assert.equal(q('#basket-sale').textContent,'70,000원');
  click('.basket-edit');change('.basket-fields input','2027-04-01');
  click('.basket-fields~.basket-buttons button:first-child');
  assert.equal(q('#basket-sale').textContent,'70,000원');
  for(const route of ['','training/','location/','udo-scooter/','udo-electric-car/','udo-ferry/','refund/','privacy/','faq/']){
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
  assert.equal(repaired.count(),1);repaired.change('#booking-ferry-time','11:00');repaired.click('#basket-add');
  assert.deepEqual(JSON.parse(repaired.saved())[1],fresh);
  for(const mode of ['normal','blocked','full']){
    const p=page({mode,raw:'malformed data'});
    assert.equal(p.count(),0);p.change('#booking-ferry-time','11:00');p.click('#basket-add');
    assert.equal(p.count(),1);
    if(mode!=='normal')assert.match(p.q('#basket-storage').textContent,/저장할 수 없어/);
    p.click('.basket-buttons button:last-child');
    assert.equal(p.count(),0);
  }
  // A flexible estimate must not become a slot, a separate item, or URL data.
  const trip=page({hash:'#fleet~2027-02-28~1~0~1'});
  trip.change('#booking-ferry-time','11:30');
  assert.match(trip.q('#booking-ferry').textContent,/11:30/);
  assert.equal(trip.w.location.hash,'#fleet~2027-02-28~1~0~1');
  trip.click('#booking-reserve');
  assert.match(trip.q('#review-ferry').textContent,/11:30/);
  trip.click('#review-add');
  assert.equal(trip.q('#basket-sale').textContent,'50,000원');
  assert.equal(JSON.parse(trip.saved())[0].ferryTime,'11:30');
  assert.match(trip.q('.basket-ferry').textContent,/11:30/);
  trip.click(dismiss);trip.change('#booking-ferry-time','12:00');trip.click('#basket-add');
  assert.equal(trip.count(),1);
  assert.match(trip.q('#basket-notice').textContent,/일정 변경/);
  const again=page({route:'faq/',raw:trip.saved()});
  again.click('#basket-open');again.click('.basket-edit');
  checkBoarding(again.q('#basket-ferry-time'),'11:30');
  again.change('#basket-ferry-time','09:00');
  again.click(save);
  assert.equal(JSON.parse(again.saved())[0].ferryTime,'09:00');
  again.click('.basket-edit');again.change('#basket-ferry-time','');again.click(save);
  assert.equal(again.q('#basket-boarding-error').hidden,false);
  assert.equal(JSON.parse(again.saved())[0].ferryTime,'09:00');
  again.change('#basket-ferry-time','16:00');again.click(save);
  assert.match(again.q('.basket-ferry').textContent,/16:00/);
  assert.equal(again.q('#basket-sale').textContent,'50,000원');
  // Legacy or malformed times require a new choice, preserving date and fleet.
  for (const ferryTime of [undefined,'',null,'08:30','09:15','11:17','16:01','16:30','24:00','09:60','11:30:10','<img>',[]]) {
    const dirty=page({raw:JSON.stringify([{...fresh,ferryTime}])});
    dirty.click('#basket-open');
    assert.equal(dirty.count(),1);
    assert.match(dirty.q('.basket-ferry').textContent,/시각 선택 필요/);
    assert.match(dirty.q('#basket-lines').textContent,/오픈카 1대 \+ 코코 1대/);
    dirty.click('.basket-edit');
    checkBoarding(dirty.q('#basket-ferry-time'));
    dirty.click(save);
    assert.equal(dirty.q('#basket-boarding-error').hidden,false);
    dirty.change('#basket-ferry-time','13:30');dirty.click(save);
    assert.deepEqual(JSON.parse(dirty.saved()),[{...fresh,ferryTime:'13:30'}]);
    assert.match(dirty.q('.basket-ferry').textContent,/13:30/);
  }
  console.log('Rental basket OK · edits, flexible ferry estimates, duplicate prevention, legacy migration, storage fallback, 10 routes');
}finally{close();}
