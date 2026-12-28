// Exercise the static shop UI with no network calls or customer submissions.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM}=require('jsdom');
const read=file=>fs.readFileSync(__dirname+'/../docs/'+file,'utf8');

async function test(hash='',today='2026-12-28T15:20:00Z'){
  const {window:w}=new JSDOM(read('index.html'),{
    url:'https://coconara.udosignature.com/'+hash,pretendToBeVisual:true,runScripts:'outside-only'
  });
  const d=w.document,q=s=>d.querySelector(s),click=s=>q(s).click();
  const errors=[];
  w.addEventListener('error',e=>errors.push(e.message));
  w.Date.now=()=>Date.parse(today);
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  w.HTMLMediaElement.prototype.pause=w.HTMLMediaElement.prototype.load=()=>{};
  w.matchMedia=()=>({matches:true});
  for(const script of ['basket','rental','drive','navigation'])w.eval(read('assets/'+script+'.js'));
  const selected=(n,id)=>{
    assert.equal(q('[name=guests]:checked').value,String(n));
    assert.equal(q('[name=model]:checked').value,id);
  };
  try {
    assert.equal(q('.pick-date').hidden,true);
    assert.equal(q('#day-strip').hidden,false);
    if(hash) {
      selected(4,'open');
      click('#coco .line-pick');
      selected(4,'coco');
      return;
    }
    if(today.startsWith('2027')){
      assert.equal(q('#coco .limited').hidden,true);
      assert.equal(q('#fami .limited').hidden,false);
      return;
    }
    assert.equal(d.querySelectorAll('.coast-model').length,3);
    click('#fleet-nav summary');
    assert.ok(q('#fleet-nav').open);
    q('#fleet-nav summary').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    assert.ok(!q('#fleet-nav').open);
    click('#coco .enlarge');
    assert.ok(q('#coast-gallery').open);
    for (const id of ['coco','fami','open','coco']) {
      const image=q('#coast-gallery img');
      assert.ok(image.src.endsWith('coast-'+id+'-1600.webp'));
      assert.ok(fs.existsSync(__dirname+'/../docs'+new URL(image.src).pathname));
      click('[aria-label="다음 사진"]');
    }
    click('[aria-label="사진 닫기"]');
    assert.equal(q('#coast-gallery').open,false);
    click('#coco .line-pick');
    selected(1,'coco');
    assert.equal(q('#cars').textContent,'코코 1대');
    assert.equal(q('#amount').textContent,'20,000원');
    assert.equal(q('#site-nav [aria-current]').getAttribute('href'),'/#selection');
    click('#open .line-pick');
    selected(2,'open');
    click('#coco .line-pick');
    selected(1,'coco');
    click('[data-guests="3"]');
    selected(3,'open'); // return to the requested two-seat car after a solo view
    click('#coco .line-pick');
    selected(3,'coco');
    click('[name=guests][value="4"]');
    click('#open .line-pick');
    selected(4,'open');
    click('[name=guests][value="1"]');
    assert.ok(q('#open .line-pick').disabled);
    click('[data-guests="4"]');
    selected(4,'open');
    click('#preview-open');
    click('#preview-edit');
    assert.equal(d.activeElement.id,'month-open');
    await new Promise(resolve=>setImmediate(resolve));
  } finally {
    w.close();
    assert.deepEqual(errors,[]);
  }
}
(async()=>{
  await test();
  await test('#selection~2027-01-05~4~open');
  await test('','2027-03-01T02:00:00Z');
  console.log('PASS: category, gallery, model seat defaults, explicit group, share, calendar, offer expiry');
})().catch(error=>{console.error(error);process.exitCode=1});
