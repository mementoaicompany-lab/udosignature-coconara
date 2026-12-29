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
function page({route='reservation/',hash='',raw,mode,now='2026-12-19T14:59:59Z'}={}){
  const {window:w}=new JSDOM(read(route+'index.html'),{
    url:'https://coconara.udosignature.com/'+route+hash,pretendToBeVisual:true,runScripts:'outside-only'
  });
  windows.push(w);
  const d=w.document;
  const q=s=>{const el=d.querySelector(s);assert.ok(el,'missing '+s);return el;};
  const click=s=>q(s).click();
  const change=(s,v)=>{const el=q(s);el.value=v;el.dispatchEvent(new w.Event('input',{bubbles:true}));};
  const time=stamp=>{w.Date.now=()=>Date.parse(stamp);w.dispatchEvent(new w.Event('pageshow'));};
  w.Date.now=()=>Date.parse(now);
  w.HTMLElement.prototype.scrollIntoView=function(){};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;};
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
  assert.equal(q('.basket-end button').disabled,true);
  assert.equal(d.querySelector('form'),null);
  const count=()=>Number(q('#basket-count').textContent);
  const saved=()=>w.localStorage.getItem(key);
  return {w,d,q,click,change,count,saved,time,tool};
}
module.exports={page,close,key};
async function run(){
  const {w,d,q,click,change,tool,time}=page();
  const date=day=>'#booking-grid [data-day="'+day+'"]';
  assert.equal(q('#booking').hidden,false);
  assert.equal(q('#booking-fallback').hidden,true);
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
  assert.ok(q('#book-coco').checked);
  assert.equal(q('#book-regular').textContent,'140,000원');
  assert.equal(q('#book-saving').textContent,'−40,000원');
  assert.equal(q('#book-amount').textContent,'100,000원');
  assert.match(q('#booking-count').textContent,/총 4대/);
  click('#booking-next');click(date('2027-03-01'));
  assert.equal(q('#book-amount').textContent,'120,000원');
  assert.ok(q('#coco s').hidden);
  click('#book-open');click('#book-fami');
  assert.ok(q('#booking-discount').hidden);
  assert.equal(q('#book-amount').textContent,'60,000원');
  click('#coco [data-step="-1"]');
  click('#coco [data-step="-1"]');
  assert.ok(!q('#book-coco').checked && q('#basket-add').disabled);
  for (const bad of ['-1','1.5','100','']) {
    change('#units-open',bad);
    assert.ok(q('#basket-add').disabled && q('#booking-copy').disabled);
    assert.equal(q('#units-open').getAttribute('aria-invalid'),'true');
  }
  change('#units-open','3');
  assert.equal(q('#book-amount').textContent,'90,000원');
  click('#booking-copy');
  assert.match(q('#booking-manual').value,/#fleet~2027-03-01~0~3~0/);
  let copied;
  w.navigator.clipboard={async writeText(text){copied=text;}};
  click('#booking-copy');
  await Promise.resolve();
  assert.match(copied,/예약 준비 중/);
  assert.match(copied,/오픈카 3대/);
  assert.match(copied,/30,000원 절약/);
  assert.equal(tool.name,'compare_udo_rentals');
  const plan=await tool.execute({day:'2026-12-19',quantities:{fami:2,coco:1}});
  assert.equal(plan.estimated,80000);
  assert.equal(plan.bookingEnabled,false);
  assert.equal(q('#book-amount').textContent,'80,000원');
  await assert.rejects(tool.execute({day:'2026-12-20',quantities:{open:1}}));
  await assert.rejects(tool.execute({day:'2026-12-21',quantities:{coco:0}}));
  time('2026-12-19T15:00:00Z');
  assert.ok(q('#basket-add').disabled);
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
  console.log('Reservation UI OK · calendar, keyboard, mixed selection, estimates, sharing, KST');
}
if (require.main===module) run().finally(close).catch(e=>{console.error(e);process.exitCode=1;});
