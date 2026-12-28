// Run against the generated site with jsdom installed or set NODE_PATH.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const read=name=>fs.readFileSync(path.resolve(__dirname,'../docs',name),'utf8');
const key='coconara:plans:v1';
const windows=[];
function page(route='',raw,mode='normal'){
  const {window:w}=new JSDOM(read(route+'index.html'),{
    url:'https://coconara.udosignature.com/'+route,pretendToBeVisual:true,runScripts:'outside-only'
  });
  windows.push(w);
  const d=w.document;
  const q=s=>{const el=d.querySelector(s);assert.ok(el,'missing '+s);return el;};
  const click=s=>q(s).click();
  const change=(s,v)=>{const el=q(s);el.value=v;el.dispatchEvent(new w.Event('change',{bubbles:true}));};
  w.Date.now=()=>Date.parse('2026-12-19T14:59:59Z');
  w.HTMLElement.prototype.scrollIntoView=function(){};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false};
  if(raw)w.localStorage.setItem(key,raw);
  if(mode==='blocked')Object.defineProperty(w,'localStorage',{get(){throw Error('disabled')}});
  if(mode==='full')w.Storage.prototype.setItem=()=>{throw Error('quota')};
  for(const script of ['basket','rental','navigation'])w.eval(read('assets/'+script+'.js'));
  assert.equal(q('#site-nav a').textContent,'홈');
  assert.equal(q('#site-nav a').getAttribute('href'),'/');
  assert.equal(q('#basket-open').hidden,false);
  assert.equal(q('.basket-end button').disabled,true);
  assert.equal(d.querySelector('form'),null);
  const count=()=>Number(q('#basket-count').textContent);
  const saved=()=>w.localStorage.getItem(key);
  return {w,d,q,click,change,count,saved};
}
try{
  const {w,d,q,click,change,count,saved}=page();
  assert.equal(count(),0);
  click('#basket-open');
  assert.equal(q('#basket-blank').hidden,false);
  click('#basket-more');
  assert.equal(q('#rental-basket').open,false);
  assert.equal(q('#ride-day').min,'2026-12-19');
  assert.equal(q('#ride-day').value,'2026-12-21');
  assert.equal(d.querySelectorAll('#week button').length,7);
  assert.ok(q('#week [data-day="2026-12-20"]').disabled);
  click('#week [data-day="2026-12-19"]');
  assert.equal(q('#ride-day').value,'2026-12-19');
  click('#month-open');
  assert.equal(q('#rental-month').open,true);
  assert.ok(q('#month-prev').disabled);
  for(const day of [18,20,26])assert.ok(q('#month-grid [data-day="2026-12-'+day+'"]').disabled);
  click('#month-next');
  assert.equal(q('#month-label').textContent,'2027년 1월');
  click('#month-next');
  assert.equal(d.querySelectorAll('#month-grid button').length,28);
  click('#month-grid [data-day="2027-02-28"]');
  assert.equal(q('#ride-day').value,'2027-02-28');
  assert.equal(q('#rental-month').open,false);
  click('[name=guests][value="3"]');
  click('#basket-add');
  assert.equal(count(),1);
  assert.deepEqual(JSON.parse(saved()),[{day:'2027-02-28',guests:3,model:'fami'}]);
  assert.equal(q('#basket-base').textContent,'70,000원');
  assert.equal(q('#basket-sale').textContent,'50,000원');
  assert.match(q('#basket-lines').textContent,/파미 1대 \+ 코코 1대/);
  click('.basket-edit');click('#rental-basket .sheet-close');click('#basket-add');
  assert.equal(count(),1);
  assert.match(q('#basket-notice').textContent,/이미/);
  click('#basket-more');
  change('#ride-day','2026-12-26');
  assert.equal(q('#basket-add').disabled,true);
  change('#ride-day','2027-03-01');
  click('#preview-open');click('#preview-add');
  assert.equal(q('#rental-preview').open,false);
  assert.equal(q('#rental-basket').open,true);
  assert.equal(q('#basket-base').textContent,'140,000원');
  assert.equal(q('#basket-sale').textContent,'110,000원');
  assert.equal(count(),2);
  click('.basket-edit');
  for(const day of ['2026-12-18','2026-12-20','2027-02-28']){
    change('.basket-fields input',day);
    assert.equal(q('.basket-fields~.basket-buttons button:last-child').disabled,true);
  }
  change('.basket-fields select','1');
  assert.ok(q('.basket-fields label:last-child select').disabled);
  click('.basket-fields~.basket-buttons button:last-child');
  assert.deepEqual(JSON.parse(saved())[0],{day:'2027-02-28',guests:1,model:'coco'});
  assert.equal(q('#basket-sale').textContent,'70,000원');
  click('.basket-edit');
  change('.basket-fields input','2027-04-01');
  click('.basket-fields~.basket-buttons button:first-child');
  assert.equal(q('#basket-sale').textContent,'70,000원');
  for(const path of ['location/','customer-guide/','udo-scooter/','udo-electric-car/','udo-ferry/','refund/','privacy/','faq/']){
    const p=page(path,saved());
    assert.equal(p.count(),2);
    p.click('#basket-open');
    assert.equal(p.q('#basket-sale').textContent,'70,000원');
    p.click('.basket-buttons button:last-child');
    assert.equal(p.count(),1);
    p.click('.basket-buttons button:last-child');
    assert.equal(p.count(),0);
    assert.equal(p.q('#basket-blank').hidden,false);
  }
  w.Date.now=()=>Date.parse('2027-02-28T15:00:01Z');
  d.dispatchEvent(new w.Event('visibilitychange'));
  assert.ok(q('#basket-cost').hidden);
  assert.equal(q('#basket-invalid').hidden,false);
  assert.equal(q('#basket-base').textContent,'0원');
  click('.basket-edit');change('.basket-fields input','2027-03-05');
  click('.basket-fields~.basket-buttons button:last-child');
  assert.equal(q('#basket-base').textContent,'30,000원');
  assert.equal(q('#basket-discount').hidden,true);
  w.localStorage.removeItem(key);
  w.dispatchEvent(new w.StorageEvent('storage',{key}));
  assert.equal(count(),0);
  const bogus={day:'2026-12-23',guests:2,model:'open',price:-42};
  const bad=[bogus,bogus,{...bogus,day:'2026-02-31'},{...bogus,guests:'3'},{...bogus,model:'<div>'},null];
  const repaired=page('',JSON.stringify(bad));
  assert.equal(repaired.count(),1);repaired.click('#basket-add');
  assert.deepEqual(JSON.parse(repaired.saved())[1],{day:'2026-12-23',guests:2,model:'open'});
  for(const mode of ['normal','blocked','full']){
    const p=page('','malformed data',mode);
    assert.equal(p.count(),0);p.click('#basket-add');
    assert.equal(p.count(),1);
    p.click('#rental-basket .sheet-close');p.click('#basket-open');
    assert.equal(p.count(),1);
    if(mode!=='normal')assert.match(p.q('#basket-storage').textContent,/저장할 수 없어/);
    p.click('.basket-buttons button:last-child');
    assert.equal(p.count(),0);
  }
  console.log('PASS: calendar, KST closures and midnight, discount expiry, basket changes, preview, local-only fallback, duplicates and 9 routes');
}finally{windows.forEach(w=>w.close())}
