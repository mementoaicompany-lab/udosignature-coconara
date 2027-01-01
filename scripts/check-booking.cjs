// Exercise the built reservation page, including old bookmarked estimates.
// Requires jsdom in the QA environment. No requests leave the page.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const read=name=>fs.readFileSync(path.resolve(__dirname,'../docs',name),'utf8');
const key='coconara:plans:v1';
const windows=[];
function close(){for (const w of windows) w.close();}
function checkBoarding(select, selected=''){
  const times=['09:00','09:30','10:00','10:30','11:00','11:30','12:00','12:30',
    '13:00','13:30','14:00','14:30','15:00','15:30','16:00'];
  assert.equal(select.tagName,'SELECT');
  assert.ok(select.required && !select.multiple && !select.disabled);
  assert.equal(select.value,selected);
  assert.deepEqual([...select.options].map(o=>o.value),['',...times]);
  assert.ok(select.options[0].disabled);
  assert.ok([...select.options].slice(1).every(o=>!o.disabled));
  for (const o of [...select.options].slice(1)) {
    assert.equal(o.textContent,o.value+(o.value.endsWith(':00')?' · 정시 출항':' · 추가 출항 가능'));
  }
  assert.ok(select.labels.length);
  assert.equal(select.validity.valueMissing,!selected);
}
function page({route='reservation/',hash='',raw,mode,now='2026-12-19T14:59:59Z'}={}){
  const {window:w}=new JSDOM(read(route+'index.html'),{
    url:'https://coconara.udosignature.com/'+route+hash,pretendToBeVisual:true,runScripts:'outside-only'
  });
  windows.push(w);
  const d=w.document;
  const q=s=>{const el=d.querySelector(s);assert.ok(el,'missing '+s);return el;};
  const click=s=>q(s).click();
  const change=(s,v)=>{
    const el=q(s);
    el.value=v;
    el.dispatchEvent(new w.Event('input',{bubbles:true}));
    if(el.tagName==='SELECT')el.dispatchEvent(new w.Event('change',{bubbles:true}));
  };
  const time=stamp=>{w.Date.now=()=>Date.parse(stamp);w.dispatchEvent(new w.Event('pageshow'));};
  w.Date.now=()=>Date.parse(now);
  w.HTMLElement.prototype.scrollIntoView=function(){};
  w.HTMLDialogElement.prototype.showModal=function(){
    this.opener=d.activeElement;
    this.open=true;
    this.querySelector('[autofocus]')?.focus();
  };
  w.HTMLDialogElement.prototype.close=function(){
    this.open=false;
    this.opener?.focus();
  };
  let tool;
  w.islandTool=t=>{tool=t};
  if(raw)w.localStorage.setItem(key,raw);
  if(mode==='blocked')Object.defineProperty(w,'localStorage',{get(){throw Error('disabled')}});
  if(mode==='full')w.Storage.prototype.setItem=()=>{throw Error('quota')};
  if(route==='reservation/')w.eval(read('assets/booking.js'));
  for(const script of ['basket','rental'])w.eval(read('assets/'+script+'.js'));
  assert.equal(q('#site-nav a').textContent.trim(),'홈');
  assert.equal(q('#site-nav a').getAttribute('href'),'/');
  assert.equal(q('#basket-more').getAttribute('href'),'/reservation/');
  assert.equal(q('#basket-open').hidden,false);
  assert.equal(d.querySelector('.basket-end button'),null);
  assert.equal(d.querySelector('form:not(#coco-review-form,#booking-request,#guest-lookup)'),null);
  const count=()=>Number(q('#basket-count').textContent);
  const saved=()=>w.localStorage.getItem(key);
  return {w,d,q,click,change,count,saved,time,tool};
}
module.exports={page,close,key,checkBoarding};
async function run(){
  const {w,d,q,click,change,tool,time}=page();
  const date=day=>'#booking-grid [data-day="'+day+'"]';
  assert.equal(q('#booking').hidden,false);
  assert.equal(q('#booking-fallback').hidden,true);
  assert.equal(d.querySelector('#booking-calendar-note, #booking-boarding input[type=time]'),null);
  assert.doesNotMatch(q('#booking-boarding').textContent,/아직 미정/);
  assert.equal(d.querySelector('#booking a[href*="guide.udosignature.com"]'),null);
  assert.doesNotMatch(q('#booking-boarding').textContent,/배 시간표와 매장 위치/);
  assert.match(q('#booking-boarding').textContent,/승선 전\s*하우목동항행인지.*?확인/s);
  assert.match(q('#booking-boarding-help').textContent,/따로 연락/);
  checkBoarding(q('#booking-ferry-time'));
  const info=JSON.parse(q('#rental-data').textContent);
  assert.equal(d.querySelectorAll('#booking-options .day-stamp').length,3);
  for (const [id,vehicle] of Object.entries(info.vehicles)) {
    assert.equal(q('#booking-options #'+id+' .day-stamp').textContent.trim(),'종일권');
    const note=q('#'+id+' .booking-limit');
    assert.equal(note.id,'limits-'+id);
    assert.equal(note.querySelector('span').textContent,vehicle.limit.replace(/ 이용 제한$/,''));
    for(const control of d.querySelectorAll('#'+id+' input,#'+id+' button')) {
      assert.equal(control.getAttribute('aria-describedby'),note.id);
    }
  }
  assert.equal(d.querySelectorAll('.ride-rules .vehicle-limits').length,0);
  assert.equal(d.querySelector('.booking-hints, .booking-alert > a'),null);
  assert.ok(q('#driver-check').textContent.includes('2종 보통'));
  assert.equal(d.querySelector('#return-time, [data-ferry], [data-ferry-return], .return-day'),null);
  assert.ok(q('#cancellation a[href="/refund/"]'));
  assert.match(q('#cancellation').textContent,/법정 청약철회에는 위약금이 없어요/);
  const dialog = q('#limit-dialog');
  assert.equal(d.querySelectorAll('#limit-dialog li').length,5);
  assert.ok(dialog.textContent.includes('동승자와 해외 면허'));
  assert.ok(dialog.textContent.includes('전액 환불이 제한될 수 있어요'));
  const limits = q('.check-limits');
  assert.equal(d.querySelectorAll('a[href="#ride-rules"]').length,2);
  assert.equal(limits.getAttribute('href'),'#ride-rules');
  assert.equal(limits.getAttribute('aria-controls'),dialog.id);
  assert.equal(limits.getAttribute('aria-haspopup'),'dialog');
  limits.click();
  assert.ok(dialog.open);
  assert.equal(d.activeElement,q('#limit-dialog .sheet-close'));
  click('#limit-dialog .sheet-close');
  assert.ok(!dialog.open);
  assert.equal(d.activeElement,limits);
  const direct = page({hash:'#ride-rules'});
  assert.ok(direct.q('#limit-dialog').open);
  direct.click('#limit-dialog');
  assert.ok(!direct.q('#limit-dialog').open);
  const refunds=[...d.querySelectorAll('#cancellation dt')].map(term=>[
    term.textContent.trim(),term.nextElementSibling.textContent.trim()
  ]);
  assert.deepEqual(refunds,[
    ['이용 전날까지 취소','전액 환불'],
    ['당일 취소·미방문','환불 제한 가능'],
    ['배 결항·매장 운행 중단','당일도 전액 환불']
  ]);
  assert.ok(q('#booking-prev').disabled);
  assert.equal(q('#booking-grid [aria-pressed=true]').dataset.day,'2026-12-21');
  for (const n of [18,20,26])assert.ok(q(date('2026-12-'+n)).disabled);
  assert.equal(q('#booking-grid [aria-current=date]').dataset.day,'2026-12-19');
  const arrow=(day,key)=>q(date(day)).dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true}));
  arrow('2026-12-21','ArrowLeft');
  assert.equal(d.activeElement.dataset.day,'2026-12-19');
  arrow('2026-12-31','ArrowRight');
  assert.equal(d.activeElement.dataset.day,'2027-01-01');
  click('#booking-reset');
  click('#booking-next');
  assert.equal(q('#booking-month-label').textContent,'2027년 1월');
  click('#booking-next');
  assert.equal(d.querySelectorAll('#booking-grid button').length,28);
  click(date('2027-02-28'));
  click('#book-open');
  click('#coco [data-step="1"]');
  click('#coco [data-step="1"]');
  assert.equal(q('#units-coco').value,'2');
  assert.equal(d.querySelector('#booking-terms'),null);
  assert.equal(d.querySelectorAll('#booking-options .special').length,1);
  assert.ok(!q('#coco.special #coco-offer').hidden);
  assert.equal(q('#coco-offer time').dateTime,info.discountEnd);
  assert.match(q('#coco-offer').textContent,/기간 한정 특가/);
  assert.equal(q('#coco strong').textContent,'20,000원');
  assert.ok(q('#book-coco').checked);
  assert.equal(q('#booking').dataset.preview,'coco');
  assert.match(q('#coco img').src,/pink-coco-journey/);
  assert.equal(q('#book-regular').textContent,'140,000원');
  assert.equal(q('#book-saving').textContent,'−40,000원');
  assert.equal(q('#book-amount').textContent,'100,000원');
  assert.match(q('#booking-count').textContent,/총 4대/);
  const review=q('#booking-review');
  assert.equal(d.querySelector('#booking-copy'),null);
  assert.equal(q('.booking-actions button').id,'booking-reserve');
  assert.equal(q('#booking-reserve').hidden,false);
  click('#booking-reserve');
  assert.ok(!review.open);
  assert.equal(d.activeElement,q('#booking-ferry-time'));
  assert.equal(q('#booking-boarding-error').hidden,false);
  change('#booking-ferry-time','10:15');
  click('#booking-reserve');
  assert.ok(!review.open);
  change('#booking-ferry-time','09:00');
  assert.equal(q('#booking-boarding-error').hidden,true);
  assert.match(q('#booking-ferry').textContent,/09:00/);
  click('#booking-reserve');
  assert.ok(review.open);
  assert.match(q('#review-ferry').textContent,/09:00/);
  assert.equal(d.activeElement,q('#booking-review .sheet-close'));
  assert.match(q('#review-note').textContent,/매장 확인 후 확정/);
  assert.equal(q('#review-date').textContent,'2027년 2월 28일 (일)');
  assert.equal(q('#review-cars').textContent,'파미 1대 · 오픈카 1대 · 코코 2대');
  assert.match(q('#review-count').textContent,/운전자 4명/);
  assert.equal(q('#review-regular').textContent,'140,000원');
  assert.equal(q('#review-saving').textContent,'−40,000원');
  assert.equal(q('#review-amount').textContent,'100,000원');
  assert.equal(d.querySelector('#review-terms'), null);
  assert.equal(review.querySelector('a[href="#driver-check"]'), null);
  assert.equal(w.localStorage.getItem(key),null);
  click('#booking-review .sheet-close');
  assert.ok(!review.open);
  assert.equal(d.activeElement,q('#booking-reserve'));
  click('#booking-next');click(date('2027-03-01'));
  assert.equal(q('#book-amount').textContent,'120,000원');
  assert.ok(q('#coco s').hidden);
  assert.ok(q('#coco-offer').hidden && !q('#coco').classList.contains('special'));
  assert.equal(q('#coco strong').textContent,'30,000원');
  click('#book-open');click('#book-fami');
  assert.ok(q('#booking-discount').hidden);
  assert.equal(q('#book-amount').textContent,'60,000원');
  click('#booking-reserve');
  assert.ok(q('#review-base').hidden && q('#review-discount').hidden && q('#review-limit').hidden);
  assert.equal(q('#review-amount').textContent,'60,000원');
  click('#booking-review .sheet-close');
  click('#coco [data-step="-1"]');
  click('#coco [data-step="-1"]');
  assert.ok(!q('#book-coco').checked && q('#basket-add').disabled);
  for (const bad of ['-1','1.5','100','']) {
    change('#units-open',bad);
    assert.ok(q('#basket-add').disabled && q('#booking-reserve').disabled);
    assert.equal(q('#units-open').getAttribute('aria-invalid'),'true');
  }
  change('#units-open','3');
  assert.equal(q('#book-amount').textContent,'90,000원');
  change('#booking-ferry-time','16:00');
  assert.equal(q('#book-amount').textContent,'90,000원');
  click('#booking-reserve');
  assert.match(q('#review-ferry').textContent,/16:00/);
  assert.ok(!q('#review-discount').hidden);
  assert.equal(q('#review-cars').textContent,'오픈카 3대');
  assert.equal(q('#review-saving').textContent,'−30,000원');
  click('#review-add');
  assert.ok(!review.open && q('#rental-basket').open);
  assert.deepEqual(JSON.parse(w.localStorage.getItem(key)),[{day:'2027-03-01',quantities:{open:3},ferryTime:'16:00'}]);
  click('#rental-basket .sheet-close');
  assert.equal(d.activeElement,q('#booking-reserve'));
  assert.equal(tool.name,'compare_udo_rentals');
  const plan=await tool.execute({day:'2026-12-19',quantities:{fami:2,coco:1}});
  assert.equal(plan.estimated,80000);
  assert.equal(plan.bookingEnabled,false);
  assert.equal(q('#book-amount').textContent,'80,000원');
  await assert.rejects(tool.execute({day:'2026-12-20',quantities:{open:1}}));
  await assert.rejects(tool.execute({day:'2026-12-21',quantities:{coco:0}}));
  click('#booking-reserve');
  assert.ok(review.open);
  time('2026-12-19T15:00:00Z');
  assert.ok(!review.open && q('#basket-add').disabled && q('#booking-reserve').disabled);
  assert.equal(d.activeElement,q('#booking-error'));
  assert.equal(q('#booking-grid [aria-current=date]').dataset.day,'2026-12-20');
  click(date('2026-12-21'));
  assert.ok(!q('#basket-add').disabled);
  for(const model of ['fami','open','coco']){
    const p=page({hash:'?model='+model});
    assert.ok(p.q('#book-'+model).checked);
    assert.equal(p.d.querySelectorAll('#booking-options :checked').length,1);
  }
  const pair=page({hash:'?model=coco'});
  assert.equal(pair.q('#booking-percent').textContent,'약 33%');
  pair.click('#book-fami');
  assert.equal(pair.q('#booking-percent').textContent,'약 29%');
  assert.equal(pair.q('#book-amount').textContent,'50,000원');
  const old=page({hash:'#selection~2027-02-28~3~open'});
  assert.equal(old.q('#units-coco').value,'1');
  assert.equal(old.q('#units-open').value,'1');
  assert.equal(old.w.location.hash,'#fleet~2027-02-28~0~1~1');
  const restored=page({hash:'#fleet~2027-03-01~2~3~4'});
  assert.equal(restored.q('#book-amount').textContent,'270,000원');
  assert.ok(page({hash:'#selection~2026-12-26'}).q('#basket-add').disabled);
  assert.ok(page({hash:'#fleet~2026-11-01~0~2~1'}).q('#basket-add').disabled);
  console.log('Reservation UI OK · calendar, keyboard, mixed selection, estimates, preview, cart, legacy links, KST');
}
if (require.main===module) run().finally(close).catch(e=>{console.error(e);process.exitCode=1;});
