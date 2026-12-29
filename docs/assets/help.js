(() => {
  'use strict';
  const root = document.querySelector('.help-page');
  if (!root) return;
  const find = selector => root.querySelector(selector);
  const input = find('#help-query');
  const clear = find('#help-clear');
  const topics = [...root.querySelectorAll('.help-topics button')];
  const filters = find('.help-filters');
  const all = find('.help-all');
  const count = find('.help-count');
  const groups = [...root.querySelectorAll('.faq-group')];
  const popular = new Set(['price', 'late', 'refund', 'wrong-port', 'return', 'license', 'three', 'time', 'today']);
  const sections = [
    [],
    [['요금·예약', 'price discount preview opening today onsite required'], ['시간·대수', 'quantity late time'], ['변경·환불', 'reschedule change refund']],
    [['항구·보관', 'port wrong-port hours luggage pickup'], ['날씨·반납', 'ferry rain return overnight cancel'], ['쿠폰·매장', 'benefits help reviews']],
    [['면허·나이', 'license age deposit foreign missing'], ['차량 선택', 'models pair two three four drivers limits training bikes space'], ['동반 탑승', 'baby passenger pet']]
  ];
  const aliases = {
    price:'요금 가격 비용 금액 정상가 일일 대여료', discount:'가격 요금 이벤트 특가 할인 2만원 3만원',
    preview:'온라인 사이트 예약 장바구니 결제 네이버예약 코코예약', opening:'일정 오픈 마감 달력', today:'지금 당일예약 오늘',
    time:'배시간 시간애매 미정 미확정 예상시간 몇시 예약시간 이전 이후', onsite:'현장결제 동일가격 매진 품절 현장예약 요금차이',
    required:'예약필수 사전예약 꼭 예약없이 워크인', pickup:'인수 수령 출발 준비물 대여방법', cancel:'결항 환불 취소 기상악화 연락',
    missing:'면허증 분실 운전면허증 깜빡 미지참 잊어버림 면허증없음', space:'덩치 체격 키 몸무게 넓은차 좁은차 좁아요 공간',
    quantity:'네이버 인원 인원수 차량 대수 수량 몇대', late:'지각 도착 늦게 탑승시간 예약시간변경 방문시간변경 늦어요',
    reschedule:'예약변경 날짜변경 일정변경', change:'예약변경 차량변경', refund:'예약취소 취소수수료 취소환불 환불규정',
    port:'위치 주소 지도 오시는길 가는길 배시간 하우목동항', 'wrong-port':'천진항 천진항에내렸어요 다른항구',
    hours:'영업시간 운영시간 오픈시간 휴무', luggage:'짐보관 캐리어보관 가방', ferry:'운항 결항 배시간 시간표 비가와요 바람 날씨',
    rain:'비가와요 비오면 우천 날씨', return:'반납시간 이용시간 마감 막배', overnight:'숙박 이틀',
    benefits:'혜택 쿠폰 할인 제휴 20% 달콤아재 훈데르트', help:'사고 고장 긴급 문의 전화 연락처', reviews:'리뷰 후기 쓰기 작성',
    license:'운전면허증 무면허 원동기', age:'나이 연령 미성년자 20살 20세', deposit:'면허증 보증 신분증 몇개 차키',
    foreign:'국제면허 외국인', models:'차종 비교 차량비교 차이 종류 추천', pair:'2인 동승 스쿠터 2인승',
    two:'2인 가격 요금', three:'3인 가족 가격 요금', four:'4인 가족 가격 요금', drivers:'운전자 혼자 동행',
    limits:'몸무게 체중 신장 키제한 탑승조건', baby:'아기 아이 어린이 유아 동승', passenger:'임신 노인 동승',
    pet:'강아지 고양이 반려견 애견 동반', training:'초보 교육 영상 연습', bikes:'바이크 자전거'
  };
  const actions = [
    ['price discount preview quantity two three four', '/reservation/', '날짜별 요금 보기'],
    ['port wrong-port hours luggage', '/location/', '오시는 길'],
    ['ferry rain late time', '/udo-ferry/', '배시간 안내'],
    ['return overnight','/reservation/#return-time','오늘 반납 시간 보기'],
    ['pickup','/reservation/#pickup','수령·반납 안내'],
    ['reschedule refund change cancel', '/reservation/#cancellation', '취소·환불 안내'],
    ['benefits', '/#benefits', '제휴 혜택 보기'],
    ['license age', '/reservation/#driver-check', '운전자 조건 보기'],
    ['limits', '/reservation/#booking-options', '차종별 제한 보기'],
    ['deposit', '/reservation/#pickup', '차량 수령 안내'],
    ['foreign baby passenger pet', '/reservation/#ride-rules', '탑승 조건 보기'],
    ['models pair drivers bikes space', '/#vehicles', '차량 비교하기'],
    ['training', '/training/', '교육영상 보기'],
    ['reviews', '/reservation/#reviews', '리뷰 보기·쓰기'],
    ['help', '.help-call', '매장에 전화하기']
  ];
  function normalize(text) {
    const people = {한:1, 두:2, 세:3, 네:4};
    return text.normalize('NFKC').toLowerCase().replace(/\s/g, '')
      .replace(/([한두세네])(?=명|사람|분)/g, n => people[n])
      .replace(/(^|\D)([1-4])(인승|인용|명|사람|분)/g, '$1$2인')
      .replace(/네이버로예약/g, '네이버예약')
      .replace(/[^a-z0-9가-힣ㄱ-ㅎㅏ-ㅣ%]/g, '');
  }
  // Index the source answers before adding the follow-up buttons.
  const entries = groups.flatMap((group, index) => [...group.querySelectorAll('details')].map(node => {
    const id = node.id.slice(4);
    const title = node.querySelector('summary').textContent;
    const keywords = normalize(title + ' ' + (aliases[id] || ''));
    return {id, node, title, topic:index+1, keywords, text:keywords + normalize(node.querySelector('p').textContent)};
  }));
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  if (!entries.length) return;
  // Prefer matching questions to incidental words in other answers.
  function search(query) {
    const full = normalize(query);
    if (!full) return new Set();
    const terms = full.match(/[1-4]인|가격|요금|얼마|당일|취소|변경|환불|결항|반납|면허|강아지|천진항|하우목동|반려|아기|비가|우천|날씨|캐리어|짐보관|쿠폰|가족|임신|고장|사고|연습|영업시간|스쿠터|전기차|네이버예약|예약|날짜|늦|분실|오늘/g);
    const tokens = terms || query.trim().split(/\s+/).map(normalize);
    for (const test of [
      item => item.keywords.includes(full),
      item => tokens.every(term => item.keywords.includes(term)),
      item => item.text.includes(full),
      item => tokens.every(term => item.text.includes(term))
    ]) {
      const results = entries.filter(test);
      if (results.length) return new Set(results);
    }
    return new Set();
  }
  function show(topic, filter = null) {
    const query = input.value.trim();
    const searching = !!query;
    const greeting = find('.help-hello p');
    const messages = ['어떤 점이 궁금하세요?', '일정이 바뀌셨나요?', '배 타기 전 확인해요!', '어떤 차를 타실 건가요?'];
    greeting.textContent = searching ? '함께 찾아볼게요!' : messages[topic] || '질문을 골라 주세요.';
    const results = searching && search(query);
    const everything = topic === -1 && !searching;
    clear.hidden = !input.value;
    topics.forEach((button, i) => button.setAttribute('aria-pressed', String(i === topic)));
    if (!filter) {
      filters.replaceChildren();
      filters.hidden = !(topic > 0);
      if (topic > 0) {
        for (const [label, slugs] of [['전체', ''], ...sections[topic]]) {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = label;
          button.setAttribute('aria-pressed', String(!slugs));
          button.addEventListener('click', () => {
            for (const chip of filters.children) chip.setAttribute('aria-pressed', String(chip === button));
            show(topic, slugs.split(' ').filter(Boolean));
          });
          filters.append(button);
        }
      }
    }
    let total = 0;
    for (const entry of entries) {
      const visible = searching ? results.has(entry) : everything ||
        (topic === 0 ? popular.has(entry.id) : entry.topic === topic && (!filter?.length || filter.includes(entry.id)));
      entry.node.open = false;
      entry.node.hidden = !visible;
      if (visible) {
        entry.node.style.setProperty('--step',String(Math.min(total,5)));
        total++;
      }
    }
    for (const group of groups) {
      group.hidden = !group.querySelector('details:not([hidden])');
      group.querySelector('h2').hidden = topic >= 0;
    }
    count.textContent = (searching ? '검색 결과 ' : '') + total + '개 질문';
    count.classList.toggle('sr-only', !searching);
    find('.help-miss').hidden = total !== 0;
    all.firstChild.textContent = everything ? '인기 질문 보기 ' : '질문 전체 보기 ';
    all.onclick = () => {
      input.value = '';
      show(everything ? 0 : -1);
      const top = find('.help-topics');
      top.scrollIntoView({block:'start'});
      topics[0].focus({preventScroll:true});
    };
  }
  const popup = find('#help-answer');
  const canShow = typeof popup?.showModal === 'function';
  const title = find('#answer-title');
  const copy = find('#answer-copy');
  const dismiss = find('.help-cap button');
  const more = find('.help-more button');
  let trigger;
  function closeAnswer() {
    if (popup.open) popup.close();
    trigger?.focus({preventScroll:true});
  }
  dismiss.onclick = closeAnswer;
  popup.addEventListener('click',event => {
    if (event.target !== popup) return;
    const {left,top,right,bottom} = popup.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) closeAnswer();
  });
  popup.addEventListener('cancel',event => { event.preventDefault(); closeAnswer(); });
  window.udoPage?.dispose?.(() => { if (popup.open) popup.close(); });
  function reveal(entry) {
    if (!entry) return;
    input.value = '';
    show(entry.topic);
    entry.node.scrollIntoView({block:'start'});
    entry.node.querySelector('summary').focus({preventScroll:true});
    if (canShow) answer(entry);
    else entry.node.open = true;
  }
  // Offer a useful next step even if it belongs to a different topic.
  const relatedQuestions = {
    price:'discount', discount:'preview', preview:'opening', opening:'today', today:'onsite',
    quantity:'drivers', late:'return', time:'late', onsite:'today', required:'onsite',
    pickup:'deposit', cancel:'refund', missing:'deposit', space:'limits', reschedule:'refund', change:'reschedule', refund:'rain',
    port:'wrong-port', 'wrong-port':'late', hours:'return', luggage:'hours', ferry:'refund',
    rain:'ferry', return:'overnight', overnight:'return', benefits:'reviews', help:'return', reviews:'benefits',
    license:'deposit', age:'license', deposit:'missing', foreign:'license', models:'limits', pair:'two',
    two:'models', three:'drivers', four:'drivers', drivers:'license', limits:'passenger', baby:'passenger',
    passenger:'age', pet:'models', training:'license', bikes:'pair'
  };
  function answer({id, title:question, node}) {
    if (!popup.open) trigger = node.querySelector('summary');
    title.textContent = question;
    copy.replaceChildren(...node.querySelector('p').textContent.split('\n').filter(Boolean).map(line => {
      const p = document.createElement('p');
      p.textContent = line;
      return p;
    }));
    const [, href, label] = actions.find(([keys]) => keys.split(' ').includes(id)) || ['', '.help-talk', '네이버 톡톡 문의'];
    const link = href.startsWith('.') ? find(href).cloneNode(false) : document.createElement('a');
    if (!href.startsWith('.')) link.href = href;
    link.className = 'answer-action';
    link.textContent = label;
    const links = find('.answer-links');
    links.replaceChildren(link);
    if (href !== '.help-talk') links.append(find('.help-talk').cloneNode(true));
    const next = byId.get(relatedQuestions[id]);
    more.parentElement.hidden = !next;
    if (next) {
      more.querySelector('span').textContent = next.title;
      more.onclick = () => answer(next);
    }
    if (!popup.open) popup.showModal();
    find('.help-scroll').scrollTop = 0;
    title.focus({preventScroll:true});
  }
  for (const entry of entries) {
    const {node} = entry;
    node.setAttribute('name','coco-help');
    if (!canShow) continue;
    const summary = node.querySelector('summary');
    summary.setAttribute('aria-controls',popup.id);
    summary.setAttribute('aria-haspopup','dialog');
    summary.addEventListener('click',event => {
      event.preventDefault();
      answer(entry);
    });
  }
  topics.forEach((button, index) => button.addEventListener('click', () => {
    input.value = '';
    show(index);
  }));
  input.addEventListener('input', () => show(input.value.trim() ? -1 : 0));
  clear.addEventListener('click', () => {
    input.value = '';
    show(0);
    input.focus();
  });
  show(0);
  for (const selector of ['.help-hello', '.help-search', '.help-topics', '.help-all']) find(selector).hidden = false;
  // Use the banner's existing waving mascot while this illustration is visible.
  const actor = find('.help-hello img');
  const banner = document.querySelector('.udo-guest img[data-wave]');
  const pause = document.querySelector('.udo-motion');
  if (actor && banner && pause && window.IntersectionObserver && window.MutationObserver) {
    const still = actor.src;
    let onScreen = false;
    function sync() {
      const wave = onScreen && !document.hidden && !pause.classList.contains('udo-start');
      const source = wave ? banner.dataset.wave : still;
      if (actor.getAttribute('src') !== source) actor.src = source;
    }
    const view = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      sync();
    });
    const controls = new MutationObserver(sync);
    controls.observe(pause,{attributes:true,attributeFilter:['class']});
    view.observe(actor);
    document.addEventListener('visibilitychange',sync,{signal:window.udoPage?.signal});
    window.udoPage?.dispose?.(() => {view.disconnect(); controls.disconnect();});
  }
  function deepLink() {
    if (location.hash.startsWith('#faq-')) reveal(byId.get(location.hash.slice(5)));
  }
  window.addEventListener('hashchange', deepLink, {signal:window.udoPage?.signal});
  if (window.udoPage) window.udoPage.ready(deepLink);
  else deepLink();
})();
