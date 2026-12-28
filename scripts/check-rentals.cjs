// Run against the public script and the actual data embedded by the static build.
// Freeze the clock so past closures and the last eligible day remain testable.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync('docs/index.html','utf8');
const source=fs.readFileSync('docs/assets/rental.js','utf8');
const config=JSON.parse(html.match(/<script[^>]+id="rental-data"[^>]*>([^<]+)<\/script>/)[1]);
assert.equal(config.quoteUrl,'https://coconara.udosignature.com/');
for (const [slug,model] of [['udo-scooter','coco'],['udo-electric-car','fami']]) {
  const page=fs.readFileSync('docs/'+slug+'/index.html','utf8');
  const payload=JSON.parse(page.match(/<script[^>]+id="rental-data"[^>]*>([^<]+)<\/script>/)[1]);
  assert.deepEqual(payload,{...config,quoteUrl:config.quoteUrl+slug+'/'});
  assert.equal(page.match(/id="rental-calculator"/g)?.length,1);
  assert.match(page,/<details[^>]*id="quote">/);
  assert.ok(page.includes('<fieldset id="rental-calculator" disabled>'));
  const total=config.vehicles[model].regular*(model==='coco'?2:1);
  assert.ok(page.includes('id="amount">'+total.toLocaleString('ko-KR')+'원<'));
  assert.ok(page.includes('name="model" value="'+model+'" checked'));
  assert.match(page,/class="btn preview-locked" disabled/);
  assert.doesNotMatch(page,/smartstore|nt_detail/);
}
// The first group a visitor sees on the FAQ page matches the guide and the no-JS totals.
const groups=JSON.parse(fs.readFileSync('docs/guide.json','utf8')).groups;
const landing=fs.readFileSync('docs/faq/index.html','utf8');
assert.equal(groups.maxSeatsPerVehicle,2);
assert.equal(groups.url,config.quoteUrl+'faq/');
assert.equal(landing.match(/id="rental-calculator"/g)?.length,1);
assert.match(landing,/name="guests" value="3" checked/);
assert.match(landing,/class="btn preview-locked" disabled/);
assert.doesNotMatch(landing,/smartstore|nt_detail/);
assert.ok(landing.includes('id="cars">파미 1대 + 코코 1대<'));
assert.deepEqual(groups.examples.map(e=>e.people),[3,4]);
for(const example of groups.examples){
  const {vehicles,people,drivers,totalKRW}=example;
  let sum=0, seats=0, count=0;
  for(const [id,n] of Object.entries(vehicles)){
    sum+=n*config.vehicles[id].regular;
    seats+=n*config.vehicles[id].seats;count+=n;
  }
  assert.equal(count,drivers);assert.equal(seats,people);assert.equal(sum,totalKRW);
  const block=landing.split('data-party="'+people+'"')[1].split('</div>')[0];
  assert.ok(block.includes(totalKRW.toLocaleString('ko-KR')+'원'));
}
const values=new Map();
const get=id=>values.get(id);
function node(props={}) {
  return {dataset:{},addEventListener(){},replaceChildren(){},setAttribute(k,v){this[k]=v;},...props};
}
for(const id of ['rental-calculator','ride-day','day-error','estimate','cars','drivers','amount-label','amount','regular','scene-car']) values.set(id,node());
values.set('rental-data',node({textContent:JSON.stringify(config)}));
const input={guests:'2',model:'fami'};
const lookup=s=>{
  if(s==='[value="coco"]')return {set checked(v){if(v)input.model='coco'}};
  const [,field,val]=s.match(/^\[name="(model|guests)"\](?:\[value="([a-z0-9]+)"\]|:checked)$/)||[];
  if(!field)return null;
  return {get value(){return input[field]},set checked(v){if(v)input[field]=val}};
};
Object.assign(get('rental-calculator'),{querySelector:lookup,querySelectorAll:()=>[]});
let tool;
const win={islandTool(t){tool=t},addEventListener(){}};
class Day extends Date {static now(){return Date.parse('2026-12-19T03:00:00Z')}}
vm.runInNewContext(source,{window:win,Date:Day,Image:class {},document:{getElementById:get,querySelector:lookup,addEventListener(){}}});
(async()=>{
  assert.equal(tool.name,'compare_udo_rentals');
  assert.equal(get('rental-calculator').disabled,false);
  const {coco}=config.vehicles;
  const nextDay=new Date(Date.parse(config.discountEnd)+86400000).toISOString().slice(0,10);
  let cases=0;
  for(const model of ['coco','fami','open'])for(const guests of [1,2,3,4]){
    const pairs=model==='coco'?0:Math.floor(guests/2);
    const solos=guests-2*pairs;
    const car=config.vehicles[model];
    for(const day of [config.discountEnd,nextDay]) {
      const result=await tool.execute({guests,model,day});
      const regular=pairs*car.regular+solos*coco.regular;
      const lower=pairs*car.discount+solos*(day===nextDay?coco.regular:coco.discount);
      assert.equal(result.link,config.quoteUrl+'#selection~'+[day,guests,guests===1?'coco':model].join('~'));
      assert.match(result.nextStep,/예약 준비 중/);
      assert.equal(result.bookingEnabled,false);
      assert.ok(!Object.hasOwn(result,'product'));
      assert.equal(result.drivers,pairs+solos);
      assert.equal(result.regular,regular);
      assert.equal(result.limitedIfAvailable,lower<regular?lower:null);
      assert.equal(get('amount').textContent,lower.toLocaleString('ko-KR')+'원');
      assert.equal(get('drivers').textContent,'운전자 '+(pairs+solos)+'명 필요');
      assert.equal(input.model,guests===1?'coco':model);
      cases++;
    }
  }
  const total=get('amount').textContent;
  for(const invalid of [{guests:0},{guests:5},{model:'other'},{day:'2027-02-29'},...config.closures.map(({date})=>({day:date})),{extra:1}]){
    await assert.rejects(tool.execute({guests:2,day:config.discountEnd,model:'open',...invalid}));
    assert.equal(get('amount').textContent,total);
  }
  console.log('PASS:',cases,'rental quotes, group driver count, offer expiry, invalid and closed dates');
})().catch(err=>{console.error(err);process.exitCode=1});
