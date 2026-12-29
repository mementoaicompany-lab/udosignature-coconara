// Test all six on-demand films without contacting the guide or playing audio.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM}=require('jsdom');
const read=file=>fs.readFileSync(__dirname+'/../docs/'+file,'utf8');
function test(route,today){
  const {window:w}=new JSDOM(read(route+'index.html'),{
    url:'https://coconara.udosignature.com/'+route,pretendToBeVisual:true,runScripts:'outside-only'
  });
  const d=w.document,q=s=>d.querySelector(s),click=s=>q(s).click();
  const errors=[];
  w.addEventListener('error',e=>errors.push(e.message));
  w.Date.now=()=>Date.parse(today);
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
  w.HTMLMediaElement.prototype.pause=w.HTMLMediaElement.prototype.load=()=>{};
  let plays=0;
  w.HTMLMediaElement.prototype.play=async()=>{plays++};
  w.matchMedia=()=>({matches:true});
  try {
    for(const script of ['basket','rental','drive','navigation'])w.eval(read('assets/'+script+'.js'));
    assert.equal(plays,0);
    const cinema=q('#cinema'),video=q('#cinema video');
    assert(!video.hasAttribute('src'));
    for(const link of d.querySelectorAll('a[data-cinema]')){
      link.click();
      assert(cinema.open);
      assert.equal(video.src,link.href);
      if (route==='training/') {
        const model = link.closest('article').id.slice(7);
        assert.ok(video.poster.endsWith('/assets/lesson-'+model+'.webp'));
        assert.ok(link.querySelector('.coastal-road .ride-frame img'));
      }
      assert.equal(q('#cinema-title').textContent,link.dataset.cinema);
      click('#cinema button');
      assert(!cinema.open);
      assert(!video.hasAttribute('src'));
    }
    assert.equal(plays,3);
    if(!route){
      assert.equal(q('#coco .limited').hidden,today.startsWith('2027'));
      assert.equal(q('#fami .limited').hidden,false);
      assert.equal(d.querySelectorAll('.coast-model').length,3);
      for(const model of ['fami','open','coco']){
        assert.equal(q('#'+model+' .line-pick').getAttribute('href'),'/reservation/?model='+model);
        click('#'+model+' .enlarge');
        assert(q('#coast-gallery').open);
        assert.equal(q('#coast-gallery img').src,q('#'+model+' .enlarge').href);
        click('#coast-gallery button');
      }
      click('#coco .enlarge');
      q('#coast-gallery').dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight'}));
      assert.equal(q('#coast-gallery img').src,q('#fami .enlarge').href);
    }
    assert.deepEqual(errors,[]);
  } finally {w.close();}
}
test('','2026-12-28T15:20:00Z');
test('','2027-02-28T15:00:00Z');
test('training/','2026-12-28T15:20:00Z');
console.log('PASS: homepage, gallery, model links, discount expiry and six on-demand videos');
