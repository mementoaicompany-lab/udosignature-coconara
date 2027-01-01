// Exercise the generated store with synthetic data only. All requests are
// intercepted, including assets, visitor counters, availability and booking.
'use strict';
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const docs = path.resolve(__dirname,'../docs');
// Use the canonical origin for account.js's storefront check. Every request is intercepted below.
const store = 'https://coconara.udosignature.com';
const desk = 'https://ops.udosignature.com/desk/';
const pay = 'https://pay.udosignature.com/';
const checkoutUrl = pay+'#checkout='+'a'.repeat(64);
const charge = {status:'payment',amount:90000,checkoutUrl};
const visits = [];
const shot = process.env.SHOTS;
const date = '2027-02-14';
const fleet = '#fleet~'+date+'~1~2~0';
const preview = '#desk-preview='+date+',1,3,0';
const valid = {coco:false,fami:true,open:true};
const posted = [], errors = [], looked = [], guestActions = [];
const ref = 'CO-20270214-AB3456';
let dayModes = {}, modeReads = 0, guestStatus = 200;
let guestBooking = {day:date,ref,status:'confirmed',payment:'paid'};
const headers = {'access-control-allow-origin':store, 'access-control-allow-methods':'GET, POST, OPTIONS',
  'access-control-allow-credentials':'true','access-control-allow-headers':'content-type, authorization'};
let network = 'ready', result = 'ok', guest = false, signedIn = true, profileReads = 0;
async function run() {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    const p = await browser.newPage({locale:'ko-KR',timezoneId:'Asia/Seoul',
      viewport:{width:1440,height:960},serviceWorkers:'block',reducedMotion:'reduce'});
    p.setDefaultTimeout(4200);
    await p.clock.setFixedTime(new Date('2026-12-30T03:00:00Z'));
    p.on('pageerror',error=>errors.push(error.message));
    await p.route('**/*',async r=>{
      const req=r.request(), url=new URL(req.url());
      const json=(data,status=200)=>r.fulfill({json:data,status,headers});
      if(url.origin===store && req.method()==='GET') {
        const file=path.resolve(docs,'.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));
        if(file.startsWith(docs+path.sep)&&fs.existsSync(file))return r.fulfill({path:file});
      }
      if(url.origin===new URL(pay).origin) {
        if(!req.isNavigationRequest()||req.method()!=='GET'||url.href!==pay||req.headers().authorization)
          errors.push('Unexpected payment request');
        visits.push(url.href);
        return r.fulfill({contentType:'text/html',body:'<p>Mock checkout</p>'});
      }
      if(url.href==='https://account.udosignature.com/api/session')return json({authenticated:signedIn});
      if(url.href==='https://account.udosignature.com/api/booking-profile'){
        if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
        if(req.method()!=='POST'||req.postData()!==JSON.stringify({consent:true})||req.headers().referer)
          errors.push('Unexpected profile request');
        profileReads++;
        return json({profile:{name:'신청예시',phone:'010-0000-1234'}});
      }
      if(url.href==='https://account.udosignature.com/api/checkout'){
        if(guest)errors.push('Guest requested a grant');
        if(req.method()==='OPTIONS') return r.fulfill({status:204,headers});
        const body=req.postDataJSON();
        if(Object.keys(body).join(',')!=='request'||!/^[-a-f0-9]{36}$/.test(body.request))
          errors.push('Unexpected checkout data');
        return json({authenticated:true,grant:'b'.repeat(64)});
      }
      if(url.href.startsWith(desk)) {
        if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
        if(req.method()==='GET'&&url.href===desk+'day-modes') {
          if(req.headers().cookie || req.headers().referer)errors.push('Calendar privacy');
          modeReads++;
          return json({days:dayModes});
        }
        if(req.method()==='POST'&&url.href===desk+'guest-booking') {
          const body=req.postDataJSON();
          if(req.headers().cookie || req.headers().authorization || req.headers().referer ||
            req.headers()['content-type']!=='application/json')errors.push('Guest lookup privacy or content type');
          guestActions.push(body);
          if(guestStatus!==200)return json({error:'Untrusted text'},guestStatus);
          const booking=body.action==='request'?{...guestBooking,cancelRequestedAt:'2027-02-13T11:30:00Z'}:guestBooking;
          return json({ok:true,booking});
        }
        if(req.method()==='GET'&&url.pathname==='/desk/availability') {
          const day=url.searchParams.get('day');
          looked.push(day);
          if(network==='ferry')return json({day,enabled:false,dayMode:'ferry',available:{coco:false,fami:false,open:false}});
          if(network==='paused')return json({day,enabled:false,paused:true,available:{coco:false,fami:false,open:false}});
          if(network==='offline')return r.abort();
          if(network==='invalid')return json({day,enabled:true,available:{...valid,open:2}});
          if(network==='stale')return json({day:'2027-01-01',enabled:true,available:valid});
          if(network==='invalid-mode')return json({day,enabled:true,available:valid,payment:'unknown'});
          if(network==='paused-pay')return json({day,enabled:true,paused:true,available:valid,payment:'toss'});
          if(network==='toss')return json({day,enabled:true,available:valid,payment:'toss'});
          return json({day,enabled:network!=='closed',available:valid});
        }
        if(req.method()==='POST'&&url.href===desk+'booking') {
          const data=req.postDataJSON();
          posted.push(data);
          if(req.headers().authorization!==(guest?undefined:'Bearer '+'b'.repeat(64))) errors.push('Member grant mismatch');
          if(req.headers().cookie || req.headers().referer ||
            req.headers()['content-type']!=='application/json')errors.push('Request privacy or content type');
          if(result==='paused')return json({paused:true,error:'온라인 예약 신청을 잠시 중단했어요.'},409);
          if(result==='offline')return r.abort();
          if(result==='conflict')return json({error:'선택한 차종의 신청이 마감됐어요.'},409);
          if(result==='bad')return json({status:'confirmed'},201);
          if(typeof result==='object')return json(result.body,result.code);
          return json({status:'requested',day:data.day,ref:'CO-20270214-AB3456',amount:90000},result==='retry'?200:201);
        }
        errors.push('Unexpected API call '+url.pathname);
      }
      return r.abort();
    });
    const loc=s=>p.locator(s);
    const click=s=>loc(s).click();
    const show=s=>loc(s).waitFor();
    const hide=s=>loc(s).waitFor({state:'hidden'});
    const text=s=>loc(s).innerText();
    const width=async (w,h=844)=>{
      await p.setViewportSize({width:w,height:h});
      await p.evaluate(()=>document.fonts.ready);
      const problems=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open],dialog[open] .sheet-body, #booking-request, #review-plan, #request-receipt, .booking-option')]
        .filter(e=>e.clientWidth && e.scrollWidth > e.clientWidth+1)
        .map(e=>[e.id||e.className,e.clientWidth,e.scrollWidth]));
      assert.deepEqual(problems,[],'overflow at '+w+': '+JSON.stringify(problems));
    };
    const snap=async id=>{
      if (!shot) return;
      fs.mkdirSync(shot,{recursive:true});
      await p.screenshot({path:path.join(shot,id+'.png'),animations:'disabled'});
    };
    const chosen=async()=>{
      await loc('#booking-ferry-time').selectOption('10:00');
      await click('#booking-reserve');
    };
    const form='#booking-request', submit='#request-send', error='#request-error';
    const field=id=>form+' [name='+id+']';
    const fill=async()=>{
      await loc(field('name')).fill('신청예시');
      await loc(field('phone')).fill('010-0000-1234');
      await loc(field('request')).fill('짐 보관을 부탁드려요.');
      await loc(field('driving')).check();
      await loc(field('consent')).check();
    };
    const noContacts = async()=>{
      const trace = await p.evaluate(()=>JSON.stringify([location.href,localStorage,sessionStorage,history.state,window.udosignatureEvents]));
      assert.doesNotMatch(trace,/신청예시|0000-1234|00001234|짐 보관을 부탁/);
    };
    await p.goto(store+'/reservation/'+preview);
    await chosen();
    assert.equal(await loc(form).isVisible(),false);
    assert.equal(await loc(submit).isDisabled(),true);
    assert.doesNotMatch(await text('#booking-options'),/잔여/);
    assert.equal(await loc('#units-fami').getAttribute('max'),'99');
    assert.equal(looked.length,0);
    assert.equal(modeReads,0);
    assert.equal(posted.length,0);
    network='paused';
    await p.goto(store+'/reservation/');
    await show('#booking-paused');
    assert.match(await text('#booking-paused'),/예약 신청을 잠시 중단/);
    assert.equal(await text('#booking-reserve span'),'요금 미리보기');
    assert.equal(await loc('#booking-options .desk-stock:visible').count(),0);
    for(const w of [320,390,768,1512]) {
      await width(w);
      if(w===390||w===1512)await snap('paused-'+w);
    }
    await p.goto(store+'/reservation/'+fleet);
    await show('#booking-paused');
    await chosen();
    await show('#review-availability button');
    assert.match(await text('#review-availability'),/잠시 중단/);
    assert.equal(await loc(form).isVisible(),false);
    assert.equal(await loc(submit).isDisabled(),true);
    assert.equal(await text('#review-amount'),'90,000원');
    await width(320);
    await snap('paused-review');
    await click('#review-add');
    await show('#rental-basket .basket-continue');
    await click('.basket-continue');
    await show('#review-availability button');
    assert.equal(await loc(submit).isDisabled(),true);
    assert.equal(posted.length,0);
    network='ready';
    await click('#review-availability button');
    await show(form);
    await hide('#booking-paused');
    await fill();
    result='paused';
    await click(submit);
    await show('#review-availability button');
    assert.match(await text('#review-availability'),/잠시 중단/);
    assert.equal(await loc(form).isVisible(),false);
    assert.equal(await loc(submit).isDisabled(),true);
    assert.equal(await loc(field('phone')).inputValue(),'');
    assert.equal(await text('#basket-count'),'1');
    assert.equal(posted.length,1);
    posted.length=0;
    result='ok';
    await click('#booking-review .sheet-close');
    await show('#booking-paused');
    await click('#booking-paused button');
    await hide('#booking-paused');
    await show('#coco .desk-stock');
    for (network of ['closed','offline','invalid','stale','invalid-mode','paused-pay']) {
      await p.goto(store+'/reservation/?test='+network+fleet);
      await chosen();
      await show('#review-availability button');
      assert.equal(await loc(form).isVisible(),false);
      assert.equal(await loc(submit).isDisabled(),true);
      assert.equal(await text('#review-amount'),'90,000원');
      await click('#review-add');
      await show('#rental-basket .basket-continue');
      assert.equal(await text('#basket-count'),'1');
    }
    network='ready';
    await p.goto(store+'/reservation/#fleet~'+date+'~0~0~1');
    await show('#coco .desk-stock');
    assert.equal(await text('#coco .desk-stock'),'매진');
    assert.equal(await loc('#units-coco').getAttribute('max'),'99');
    await chosen();
    await show('#review-availability button');
    assert.match(await text('#review-availability'),/매진/);
    assert.equal(await loc(submit).isDisabled(),true);
    assert.equal(posted.length,0);
    await p.goto(store+'/faq/');
    await click('#basket-open');
    await width(320);
    await snap('basket');
    await click('.basket-continue');
    await show(form);
    assert.equal(await text('#review-ferry'),'10:00쯤');
    assert.equal(await text('#review-cars'),'파미 1대 · 오픈카 2대');
    assert(!p.url().includes('10:00'));
    await show('#request-fill');
    assert.equal(profileReads,0);
    await click('#request-fill');
    await p.waitForFunction(()=>document.querySelector('[name=phone]').value==='010-0000-1234');
    assert.equal(profileReads,1);
    assert.equal(await loc(field('name')).inputValue(),'신청예시');
    await noContacts();
    await click('#request-guest');
    await hide('#request-fill');
    assert.equal(await loc(field('name')).inputValue(),'');
    assert.equal(await loc(field('phone')).inputValue(),'');
    await click('#request-member');
    for (const w of [320,390,768,1512]){
      await width(w);
      await loc('#booking-review').evaluate(e=>{e.scrollTop=0;});
      if(w===390||w===1512)await snap('form-'+w);
    }
    await width(390);
    await click(submit);
    assert.match(await text(error),/신청자명/);
    await loc(field('name')).fill('신청예시');
    await loc(field('phone')).fill('1234');
    await click(submit);
    assert.match(await text(error),/전화번호/);
    await loc(field('phone')).fill('01000001234');
    await loc(field('phone')).press('Enter');
    await click(submit);
    assert.match(await text(error),/운전자/);
    await click(field('driving'));
    await click(submit);
    assert.match(await text(error),/개인정보/);
    await click(form+' a[href="#ride-rules"]');
    await show('#limit-dialog');
    await click('#limit-dialog .sheet-close');
    await fill();
    await noContacts();
    assert.equal(posted.length,0);
    await loc(submit).scrollIntoViewIfNeeded();
    await snap('form-mobile-end');
    result='conflict';
    await click(submit);
    await show(error);
    assert.match(await text(error),/마감/);
    assert.equal(await text('#basket-count'),'1');
    result='offline';
    await loc(submit).evaluate(b=>{b.click();b.click()});
    await loc(error).filter({hasText:'다시 눌러'}).waitFor();
    assert.equal(posted.length,2);
    result='bad';
    await click(submit);
    await p.waitForFunction(()=>!document.querySelector('#request-send').disabled);
    assert.equal(posted.length,3);
    assert.equal(await loc('#request-receipt').isVisible(),false);
    result='retry';
    await click(submit);
    await show('#request-receipt');
    assert.equal(posted.length,4);
    assert.equal(posted[1].token,posted[2].token);
    assert.deepEqual(posted[1],posted[3]);
    const {token,...payload}=posted[1];
    assert.match(token,/^[0-9a-f-]{36}$/);
    assert.deepEqual(payload,{day:date,quantities:{fami:1,open:2,coco:0},ferryTime:'10:00',
      name:'신청예시',phone:'01000001234',request:'짐 보관을 부탁드려요.',consent:true});
    assert.equal(await text('#request-ref'),'CO-20270214-AB3456');
    assert.match(await text('#request-receipt'),/매장 확인 후 확정/);
    assert.equal(await text('#basket-count'),'0');
    assert.equal(await loc(field('phone')).inputValue(),'');
    await noContacts();
    await width(320); await width(390); await snap('received');
    await click('#request-done');
    await click('#basket-add');
    await click('.basket-continue');
    await show('#review-availability');
    assert.match(await text('#review-availability'),/이미 신청/);
    assert.equal(await loc(submit).isDisabled(),true);
    await click('#booking-review .sheet-close');
    await click('#open [data-step="-1"]');
    await chosen();
    await show(form);
    await fill();
    result='ok';
    await click(submit);
    await show('#request-receipt');
    assert.equal(posted.length,5);
    assert.notEqual(posted[4].token,token);
    await click('#request-done');
    await p.goto(store+'/reservation/#fleet~2027-12-30~1~0~0');
    assert.equal(await loc('[data-day="2027-12-31"]').isDisabled(),true);
    assert.equal(await loc('#booking-next').isDisabled(),true);
    await chosen();await show(form);
    await p.evaluate(hash=>{location.hash=hash;},preview);
    await hide('#booking-review');
    await chosen();
    assert.equal(await loc(submit).isDisabled(),true);
    assert.equal(posted.length,5);
    guest=true;
    await p.goto(store+'/faq/?guest=1#basket');
    await show('#rental-basket [data-guest-note]');
    assert.equal(await loc('#basket-more').getAttribute('href'),'/reservation/?guest=1');
    const viaCart=await loc('.basket-continue').first().getAttribute('href');
    assert(viaCart.startsWith('/reservation/?guest=1#cart~'));
    await p.goto(store+viaCart);
    await show('#request-method');
    assert.equal(new URL(p.url()).search,'?guest=1');
    assert.equal(await loc('#request-guest').getAttribute('aria-pressed'),'true');
    assert.equal(await loc('#request-fill').isVisible(),false);
    await fill();
    await click(submit);
    await show('#request-receipt');
    assert.equal(posted.length,6);
    signedIn=false;
    // Fresh visitor on the ordinary reservation URL, without a login redirect.
    await p.goto(store+'/reservation/#fleet~2027-04-10~1~0~0');
    await chosen();
    await show('#request-guest-note');
    await hide('#request-method');
    await hide('#request-fill');
    await fill();
    await click(submit);
    await show('#request-receipt');
    assert.equal(posted.length,7);
    assert.equal(profileReads,1);
    network='toss';
    for(const member of [false,true]) {
      guest=!member;
      signedIn=member;
      await p.goto(store+'/reservation/?test=payment-'+member+fleet);
      await chosen();
      await show('#review-payment');
      await hide('#review-note');
      if(member)await show('#request-fill');
      assert.equal(await text('#review-amount-label'),'오늘 결제할 금액');
      assert.equal(await text('#review-amount'),'90,000원');
      assert.equal(await text(submit),'90,000원 결제하기');
      assert.match(await text('#review-payment'),/가상계좌.*입금/);
      assert.match(await text('#request-payment'),/토스페이먼츠/);
      assert.match(await text('#refund-deadline'),/2027년 2월 13일 .*밤 11시 59분/);
      assert.equal(await loc(field('refundConsent')).isChecked(),false);
      for(const w of [320,390,768,1512]) {
        await width(w);
        if(w===390||w===1512)await snap('checkout-'+w+'-'+member);
      }
      await width(390);
      const initial=posted.length;
      await fill();
      await click(submit);
      assert.match(await text(error),/당일 취소와 환불/);
      assert.equal(posted.length,initial);
      await loc(field('refundConsent')).check();
      await click(submit);
      assert.match(await text(error),/전액 결제/);
      assert.equal(posted.length,initial);
      await loc(field('payConsent')).check();
      await loc(submit).scrollIntoViewIfNeeded();
      await snap('checkout-mobile-end');
      if(member) {
        await click('#request-guest');
        assert.equal(await loc(field('refundConsent')).isChecked(),false);
        assert.equal(await loc(field('payConsent')).isChecked(),false);
        await click('#request-member');
        await fill();
        await loc(field('refundConsent')).check();
        await loc(field('payConsent')).check();
      }
      if(!member) {
        for(const invalid of [
          {amount:89999},{amount:'90000'},{status:'requested'},
          {checkoutUrl:checkoutUrl+'0'},{checkoutUrl:checkoutUrl.slice(0,-1)},
          {checkoutUrl:checkoutUrl.replace('/#','/?amount=90000#')},
          {checkoutUrl:checkoutUrl.replace('/#','/other/#')},
          {checkoutUrl:checkoutUrl.replace('.com','.com.invalid')},
          {checkoutUrl:checkoutUrl.replace('https:','http:')},
          {checkoutUrl:[checkoutUrl]}
        ]) {
          result={code:201,body:{...charge,...invalid}};
          await click(submit);
          await show(error);
          if('amount' in invalid)assert.match(await text(error),/금액/);
          assert.equal(visits.length,0);
          assert.equal(await loc('#request-receipt').isVisible(),false);
          assert.deepEqual(posted.at(-1),posted[initial]);
          await noContacts();
        }
        result={code:409,body:{error:'결제 기한이 지났어요.'}};
        await click(submit);
        await show('#review-payment');
        await show(error);
        assert.match(await text(error),/기한/);
        assert.equal(await loc(field('refundConsent')).isChecked(),false);
        assert.equal(await loc(field('payConsent')).isChecked(),false);
        assert.deepEqual(posted.at(-1),posted[initial]);
        await loc(field('refundConsent')).check();
        await loc(field('payConsent')).check();
      }
      result={code:member?201:200,body:charge};
      const count=posted.length;
      await Promise.all([p.waitForURL(checkoutUrl),loc(submit).evaluate(b=>{b.click();b.click();})]);
      assert.equal(posted.length,count+1);
      if(!member)assert.notEqual(posted.at(-1).token,posted[initial].token);
      assert.deepEqual(posted.at(-1),{...payload,payment:'toss',refundPolicy:'coco-20270101-v1',amount:90000,token:posted.at(-1).token});
      assert.equal(p.url(),checkoutUrl);
      await p.goBack();
      await hide('#booking-review');
      await chosen();
      await show('#review-payment');
      assert.equal(await loc(field('payConsent')).isChecked(),false);
      assert.equal(await loc(field('phone')).inputValue(),'');
      await noContacts();
      assert(!await p.evaluate(()=>JSON.stringify([sessionStorage,localStorage,history.state]).includes('a'.repeat(64))));
    }
    // Crossing midnight invalidates the previous full-refund notice before any POST.
    const countBeforeMidnight = posted.length;
    await p.clock.setFixedTime(new Date('2027-02-13T14:59:00Z'));
    await p.goto(store+'/reservation/?test=midnight'+fleet);
    await chosen();
    await show('#review-payment');
    await fill();
    await loc(field('refundConsent')).check();
    await loc(field('payConsent')).check();
    await p.clock.setFixedTime(new Date('2027-02-13T15:00:00Z'));
    await click(submit);
    await show(error);
    assert.match(await text('#refund-deadline'),/오늘 이용/);
    assert.equal(await loc(field('refundConsent')).isChecked(),false);
    assert.equal(await loc(field('payConsent')).isChecked(),false);
    assert.equal(posted.length,countBeforeMidnight);
    assert.deepEqual(visits,[pay,pay]);

    // Known closures disable the calendar even while the store is on hold.
    await p.clock.setFixedTime(new Date('2027-02-13T01:00:00Z'));
    const daySelector=day=>'#booking-grid [data-day="2027-02-'+day+'"]';
    network='paused';
    dayModes={[date]:'ferry','2027-02-15':'closed'};
    await p.goto(store+'/reservation/?test=modes'+fleet);
    await show('#booking-day-notice');
    assert.match(await text('#booking-day-notice'),/결항/);
    for (const [n,label] of [[14,'결항'],[15,'휴무']]) {
      assert.equal(await text(daySelector(n)+' small'),label);
      assert.equal(await loc(daySelector(n)).isDisabled(),true);
      assert.equal(await loc(daySelector(n)).getAttribute('aria-pressed'),'false');
    }
    for (const item of ['#booking-reserve','#basket-add']) assert.equal(await loc(item).isDisabled(),true);
    await width(320);
    await click(daySelector(13));
    await loc(daySelector(13)).press('ArrowRight');
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.day),'2027-02-16');
    await click(daySelector(16));
    await hide('#booking-day-notice');
    await show('#booking-paused');
    // A later availability or booking response overrides a stale calendar.
    dayModes={};
    network='ferry';
    await p.goto(store+'/reservation/?test=ferry'+fleet);
    await show('#booking-day-notice');
    assert.equal(await text(daySelector(14)+' small'),'결항');
    network='ready';
    result={code:409,body:{error:'휴무일에는 예약할 수 없어요.'}};
    await click(daySelector(16));
    await chosen();
    await show(form);
    await fill();
    await click(submit);
    await hide('#booking-review');
    await show('#booking-day-notice');
    assert.equal(await text(daySelector(16)+' small'),'휴무');
    assert.equal(await loc('#booking-reserve').isDisabled(),true);
    // Once the store reopens, background refresh should allow the day again.
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await hide('#booking-day-notice');
    assert.equal(await loc(daySelector(16)).isDisabled(),false);
    assert.equal(await loc('#booking-reserve').isDisabled(),false);

    // Visit the guest form through client-side navigation as well as direct loads.
    await click('#cancellation a[href="/refund/"]');
    await show('#guest-lookup');
    assert.equal(await loc('#guest-booking a[href*="/orders/"]').getAttribute('href'),
      'https://account.udosignature.com/orders/?returnTo=https%3A%2F%2Fcoconara.udosignature.com%2F');
    const enter=async()=>{
      await loc('#guest-ref').fill(ref.toLowerCase());
      await loc('#guest-phone').fill('010-0000-1234');
      await click('#guest-find');
    };
    await loc('#guest-ref').fill('incomplete');
    await loc('#guest-phone').fill('123');
    await click('#guest-find');
    assert.equal(guestActions.length,0);
    await enter();
    await show('#guest-cancel');
    assert.deepEqual(guestActions,[{action:'lookup',ref,phone:'01000001234'}]);
    assert.match(await text('#guest-summary'),/예약확정.*결제완료/);
    await click('#guest-cancel');
    await show('#guest-send');
    for (const w of [320,390,768,1512]) await width(w);
    await click('#guest-back');
    assert.equal(guestActions.length,1);
    await loc('#guest-phone').fill('010-0000-1235');
    await hide('#guest-result');
    await enter();
    await click('#guest-cancel');
    await loc('#guest-send').evaluate(b=>{b.click();b.click();});
    await loc('#guest-status').filter({hasText:'접수'}).waitFor();
    assert.equal(guestActions.length,3);
    assert.deepEqual(guestActions.at(-1),{action:'request',ref,phone:'01000001234'});
    await hide('#guest-cancel');
    assert.equal(await loc('#guest-phone').inputValue(),'');
    await noContacts();
    assert(!await p.evaluate(value=>JSON.stringify([location.href,localStorage,sessionStorage,history.state]).includes(value),ref));
    await p.goto(store+'/refund/?test=guest#guest-booking');
    assert.equal(await loc('#guest-ref').inputValue(),'');
    const original=guestBooking;
    for (const patch of [{payment:'pending'},{payment:'refunded'},{status:'completed'},{status:'cancelled'},
                         {cancelRequestedAt:'2027-01-20T09:00:00Z'},{cancelReason:'결항 <b>기상 악화</b>'},
                         {cancelReason:'매장 휴무',status:'cancelled',payment:'refunded'}]) {
      guestBooking={...original,...patch};
      await enter();
      await show('#guest-result');
      await hide('#guest-cancel');
      if(patch.cancelReason) {
        assert.equal(await text('#guest-reason'),'취소 사유 · '+patch.cancelReason);
        assert.equal(await loc('#guest-reason *').count(),0);
        assert.match(await text('#guest-result'),patch.payment==='refunded'?/환불완료/:/결제완료/);
      }
    }
    guestBooking={...original,status:'requested',payment:'unpaid'};
    guestStatus=404;
    await enter();
    await loc('#guest-status').filter({hasText:'찾을 수 없어요'}).waitFor();
    await hide('#guest-result');
    guestStatus=200;
    await enter();
    await click('#guest-cancel');
    guestStatus=409;
    await click('#guest-send');
    await loc('#guest-status').filter({hasText:'다시 조회'}).waitFor();
    await hide('#guest-send');
    guestStatus=200;
    await enter();
    await click('#guest-cancel');
    const before=guestActions.length;
    await p.clock.setFixedTime(new Date('2027-02-13T15:00:00Z'));
    await click('#guest-send');
    await hide('#guest-send');
    assert.match(await text('#guest-note'),/기한/);
    assert.equal(guestActions.length,before);
    await enter();
    await show('#guest-result');
    await hide('#guest-cancel');
    await click('#guest-lookup button[type="reset"]');
    await hide('#guest-result');
    assert.equal(await loc('#guest-ref').inputValue(),'');
    await noContacts();
    assert.deepEqual(errors,[]);
    console.log('Mock reservation OK · no external requests, 320–1512px, pause/reopen, consent, preview, cart, KST, sold-out, retry, 409, 200, 201, member/guest payment handoff, amount and URL checks, day modes, guest lookup/cancel, midnight cutoff');
  } finally {
    await browser.close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
