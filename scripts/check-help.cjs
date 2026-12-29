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
  all.forEach((id, i) => {
    assert.equal(q('#faq-' + id + ' summary').textContent, schema[i].name);
    assert.equal(q('#faq-' + id + ' p').textContent, schema[i].acceptedAnswer.text);
  });
  assert.equal(q('.help-talk').hostname, 'talk.naver.com');
  assert.equal(q('.help-topics').hidden, true);
  w.eval(fs.readFileSync(path.resolve(__dirname, '../docs/assets/help.js'), 'utf8'));
  assert.equal(q('#faq-reviews .help-next a').getAttribute('href'),'/reservation/#reviews');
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
    click(selector + ' summary');
    assert.equal(q(selector).open, true);
    click(selector + ' .help-next button');
    const next = q('.faq details[open]');
    assert.notEqual(next.id, 'faq-' + id);
    assert.equal(next.hidden, false);
    assert.equal(next.querySelector('summary'), d.activeElement);
    assert.equal(q('#help-query').value, '');
  }
  for (const [query, expected] of Object.entries({
    '리뷰 쓰기':'reviews', '우도 전기차 3인승':'three', '세 명':'three', '4인 가족':'four', '천진항에 내렸어요':'wrong-port',
    '면허증':'license', '예약취소':'refund', '비가 와요':'rain', '강아지':'pet', '반납':'return',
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
  assert.equal(q('#faq-pet').open, true);
  controller.abort();
  hash('price');
  assert.equal(q('#faq-price').open, false);
  console.log('FAQ OK, ' + all.length + ' static answers, 9 topic filters, search, follow-ups, hash links and page cleanup');
} finally {
  close();
}
