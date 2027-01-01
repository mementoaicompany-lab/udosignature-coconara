// Test the generated data and pricing code without a browser or network access.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname,'../docs',file),'utf8');
const html = read('reservation/index.html');
const data = html.match(/<script[^>]+id="rental-data"[^>]*>([^<]+)<\/script>/)[1];
const config = JSON.parse(data);
assert.equal(config.quoteUrl,'https://coconara.udosignature.com/reservation/');
assert.ok(html.includes('id="booking-grid"') && html.includes('id="basket-add"'));
assert.doesNotMatch(html,/name="guests"|id="rental-calculator"/);
for (const slug of ['','udo-scooter/','udo-electric-car/','faq/','location/','udo-ferry/']) {
  const page = read(slug+'index.html');
  const payload = JSON.parse(page.match(/<script[^>]+id="rental-data"[^>]*>([^<]+)<\/script>/)[1]);
  assert.deepEqual(payload,{...config,quoteUrl:'https://coconara.udosignature.com/'+slug});
  assert.doesNotMatch(page,/name="guests"|id="rental-calculator"/);
}
let api;
class Day extends Date {
  static now() { return Date.parse('2026-10-31T14:59:59Z'); }
}
vm.runInNewContext(read('assets/rental.js'), {
  window:{addEventListener(){},setInterval(){},cocoReservation(value){api=value;}},
  Date:Day,URL,
  document:{getElementById(){return {textContent:data};},addEventListener(){}}
});
assert.equal(api.kstDate(),'2026-10-31');
for (const mode of ['ferry','closed']) {
  const day='2027-01-10';
  api.modes.set(day,mode);
  assert.equal(api.dayMode(day),mode);
  assert.equal(api.validDay(day),false);
  assert.equal(api.quote({day,quantities:{open:1}}),null);
  api.modes.clear();
  assert.equal(api.validDay(day),true);
}
for(const [day,cocoPrice] of [
  ['2026-10-31',30000],['2026-11-01',20000],['2027-02-28',20000],['2027-03-01',30000]
]) {
  for(let fami=0;fami<=2;fami++)for(let open=0;open<=2;open++)for(let coco=0;coco<=3;coco++){
    const quantities={fami,open,coco};
    const q=api.quote({day,quantities});
    if(!fami&&!open&&!coco){assert.equal(q,null);continue;}
    const regular=(fami+open)*40000+coco*30000;
    const estimated=(fami+open)*30000+coco*cocoPrice;
    assert.equal(q.drivers,fami+open+coco);
    assert.equal(q.regular,regular);
    assert.equal(q.estimated,estimated);
    assert.equal(q.limitedIfAvailable,regular>estimated ? estimated : null);
    assert.equal(q.saving,regular-estimated);
    assert.equal(q.link,config.quoteUrl+'#fleet~'+[day,fami,open,coco].join('~'));
    assert.equal(q.bookingEnabled,false);
    assert.match(q.terms,/선착순/);
  }
}
for(const day of ['2026-10-30','2026-12-20','2026-12-26','2026-11-31','2027-02-29',123,null]){
  assert.equal(api.quote({day,quantities:{open:1}}),null);
}
for(const quantities of [undefined,[],{},null,{open:100},{open:1,fami:-1},{coco:1.5},{coco:'2'},{other:1}]){
  assert.equal(api.quote({day:'2027-03-01',quantities}),null);
}
assert.equal(api.quote({day:'2028-02-29',quantities:{open:99}}).regular,3960000);
console.log('Rental estimates OK · 140 mixed fleets, date limits, seasonal pricing and shared links');
