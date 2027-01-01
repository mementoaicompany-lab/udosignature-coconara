// Test generated HTML and the optional FAQ controls. No API calls or live chats.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { page, close } = require('./check-booking.cjs');

try {
  const { w, d, q, click, change } = page({ route:'faq/' });
  const select = selector => [...d.querySelectorAll('.help-page ' + selector)];
  const visible = () => select('.faq-group:not([hidden]) details:not([hidden])').map(node => node.id.slice(4));
  const all = visible();
  const controller = new w.AbortController();
  w.udoPage = { signal:controller.signal, ready:fn => fn() };
  // The unenhanced page still shows the entire FAQ and real contact links.
  const data = JSON.parse(q('script[type="application/ld+json"]').textContent);
  const schema = data['@graph'].find(item => item['@type'] === 'FAQPage').mainEntity;
  assert.ok(all.length >= 26);
  assert.equal(new Set(all).size, all.length);
  assert.equal(all.length, schema.length);
  const boarding=q('#faq-time p').textContent;
  assert.match(boarding,/하우목동항/);
  assert.match(boarding,/예상|대략|가까운/);
  assert.doesNotMatch(boarding,/아직 미정|미정[’”']?\s*(?:을|도)\s*(?:선택|고르|고를)/);
  assert.match(q('#faq-late p').textContent,/영업시간|운영시간/);
  all.forEach((id, i) => {
    assert.equal(q('#faq-' + id + ' summary').textContent, schema[i].name);
    assert.equal(q('#faq-' + id + ' p').textContent, schema[i].acceptedAnswer.text);
  });
  assert.equal(q('.help-talk').hostname, 'talk.naver.com');
  assert.equal(q('.help-topics').hidden, true);
  w.eval(fs.readFileSync(path.resolve(__dirname, '../docs/assets/help.js'), 'utf8'));
  const popup=q('#help-answer');
  assert.equal(popup.open,false);
  const start = visible();
  assert.ok(start.length > 0 && start.length < all.length);
  const covered = new Set();
  const buttons = select('.help-topics button');
  for (const topic of buttons.slice(1)) {
    topic.click();
    const group = visible();
    assert.equal(select('.help-filters button').length, 4);
    const ids = [];
    for (const chip of select('.help-filters button').slice(1)) {
      chip.click();
      assert.ok(visible().length);
      ids.push(...visible());
    }
    assert.deepEqual(ids.sort(), group.sort());
    group.forEach(id => covered.add(id));
  }
  assert.deepEqual(covered, new Set(all));
  for (const id of all) {
    const selector = '#faq-' + id;
    change('#help-query', q(selector + ' summary').textContent);
    assert.ok(visible().includes(id), id);
    const summary=q(selector+' summary');
    const before = visible();
    summary.focus();
    click(selector + ' summary');
    assert.equal(q(selector).open,false);
    assert.equal(popup.open,true);
    assert.equal(q('#answer-title'),d.activeElement);
    assert.equal(q('#answer-title').textContent,summary.textContent);
    assert.equal(select('#answer-copy p').map(p=>p.textContent).join('\n'),q(selector+' p').textContent);
    if(id==='refund'){
      assert.equal(q('.answer-action').getAttribute('href'),'/refund/#guest-booking');
      assert.equal(select('#answer-copy p').length,4);
    }
    if(id==='reviews')assert.equal(q('.answer-action').getAttribute('href'),'/reviews/');
    const related=q('.help-more button span').textContent;
    click('.help-more button');
    assert.equal(q('#answer-title').textContent,related);
    assert.notEqual(related,summary.textContent);
    assert.equal(popup.open,true);
    click('.help-cap button');
    assert.equal(popup.open,false);
    assert.equal(summary,d.activeElement);
    assert.equal(q('#help-query').value,summary.textContent);
    assert.deepEqual(visible(),before);
  }
  for (const [query, expected] of Object.entries({
    '현장결제':'onsite','시간애매':'time','시간변경':'late','보증':'deposit','면허증 분실':'missing',
    '리뷰 쓰기':'reviews', '우도 전기차 3인승':'three', '세 명':'three', '4인 가족':'four', '천진항에 내렸어요':'wrong-port',
    '면허증':'license', '예약취소':'refund','위약금':'refund','노쇼':'refund','청약철회':'refund', '비가 와요':'rain', '강아지':'pet', '반납':'return',
    '당일 예약':'today', '짐 보관':'luggage', '가격':'price', '쿠폰':'benefits', '오늘 남은 차량':'today',
    '차량 비교':'models', '늦으면 어떻게 하나요':'late', '네이버로 예약할 수 있나요?':'preview'
  })) {
    change('#help-query', query);
    assert.ok(visible().includes(expected), query);
  }
  for (const [query, id] of Object.entries({'환불':'refund','반납':'return','20%':'benefits','여행 날짜 변경':'reschedule'})) {
    change('#help-query', query);
    assert.equal(visible()[0], id);
  }
  change('#help-query', '<img src=x>');
  assert.deepEqual(visible(), []);
  assert.equal(q('.help-miss').hidden, false);
  click('#help-clear');
  assert.deepEqual(visible(), start);
  click('.help-all');
  assert.deepEqual(visible(), all);
  click('.help-all');
  assert.deepEqual(visible(), start);
  const hash = id => {
    w.history.replaceState({}, '', '#faq-' + id);
    w.dispatchEvent(new w.Event('hashchange'));
  };
  hash('pet');
  assert.equal(popup.open,true);
  assert.equal(q('#answer-title').textContent,q('#faq-pet summary').textContent);
  popup.dispatchEvent(new w.Event('cancel',{cancelable:true}));
  assert.equal(popup.open,false);
  controller.abort();
  hash('price');
  assert.equal(popup.open,false);
  console.log('FAQ OK, ' + all.length + ' static answers, 9 topic filters, search, follow-ups, hash links and page cleanup');
} finally {
  close();
}
