/* Quotes stay in this tab. Explicit copies can include the selection in a URL fragment. */
(() => {
  'use strict';
  const kstDate = (ms = Date.now()) => new Date(ms + 9*3600000).toISOString().slice(0,10);
  const money = amount => amount.toLocaleString('ko-KR') + '원';
  const el = id => document.getElementById(id);
  const sale = document.querySelector('[data-through]');
  const offer = document.querySelector('[data-offer]');
  function checkSale() {
    if (offer && kstDate()>offer.dataset.offer) {
      offer.hidden=true;
      document.querySelectorAll('.coast-spread #coco .limited').forEach(x=>{x.hidden=true;});
    }
    if (!sale || kstDate() <= sale.dataset.through) return;
    document.querySelectorAll('#coco .limited, .solo .limited').forEach(x => { x.hidden = true; });
    sale.querySelector('strong').textContent = '코코의 시즌 할인 기간이 끝났습니다.';
    sale.querySelector('p').textContent = '아래 금액은 정상가 기준 예상 요금입니다.';
  }
  // Re-evaluate dated labels on detail pages and open calculators across Korean midnight.
  let lastDay = kstDate();
  const syncDay = () => {
    if (document.hidden || lastDay===kstDate()) return;
    lastDay=kstDate();
    if (el('rental-calculator')) refresh();
    else checkSale();
  };
  const events = {signal: window.udoPage?.signal};
  document.addEventListener('visibilitychange',syncDay,events);
  window.addEventListener('pageshow',syncDay,events);
  const timer=window.setInterval?.(syncDay,60000);
  window.udoPage?.dispose(()=>clearInterval(timer));
  checkSale();
  const input = el('question');
  if (input) {
    const box = input.closest('.searchbox');
    box.hidden = false;
    const chips = [...box.querySelectorAll('button')];
    const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[\s,·.?!]/g,'')
      .replace(/([한두세네])(?:명|분|사람)/g,(_,n)=>String('한두세네'.indexOf(n)+1)+'인')
      .replace(/([1-4])(?:인승|인용|명|사람)/g,'$1인')
      .replace(/([1-9])만원/g,(_,n)=>n+'0000원')
      .replace(/전기스쿠터|전동스쿠터|오토바이|바이크/g,'스쿠터')
      .replace(/전동차/g,'전기차').replace(/요금|비용|정상가(?!격)/g,'가격')
      .replace(/동반탑승자|동반자|동행자/g,'동승자').replace(/전연령|연령/g,'나이')
      .replace(/무면허|운전면허/g,'면허').replace(/어린이|아이동반|유아동반/g,'유아')
      .replace(/종일권|하루대여/g,'종일').replace(/렌트|렌탈/g,'대여')
      .replace(/네이버에서|네이버로/g,'네이버')
      .replace(/리뷰|내돈내산|솔직후기/g,'후기');
    const groups = [...document.querySelectorAll('.faq-group')];
    const questions = [...document.querySelectorAll('.faq-group details')].map(row=>{
      const title = row.querySelector('summary').textContent;
      return {row,title,answer:normalize(row.textContent)};
    });
    const seatGuide = el('selection');
    let expanded;
    function search() {
      const raw = input.value.trim();
      const words = [...new Set(raw.normalize('NFKC')
        .replace(/([한두세네1-4])\s+(명|분|사람|인)/g,'$1$2')
        .replace(/전\s+연령/g,'전연령')
        .replace(/날짜\s*선택(?:이)?\s*(?:안\s*(?:됨|돼요|되요)|불가)/g,'날짜선택')
        .replace(/(내돈내산|솔직후기|후기|리뷰|친절)/g,' $1 ')
        .replace(/([1-9])\s*만\s*원/g,'$1만원')
        .replace(/(제주도?|우도|코코나라|전기스쿠터|전동스쿠터|스쿠터|오토바이|바이크|전동차|전기차|[1-4]인[용승]?|[한두세네1-4](?:명|분|사람)|가격|요금|대여|렌트|예약|운전면허|무면허|면허|환불|동승자)/g,' $1 ')
        .trim().split(/\s+/).map(normalize).filter(Boolean))];
      const query = words.filter(w=>!['제주','제주도','우도','코코나라'].includes(w));
      const party = query.find(w=>/^[1-4]인$/.test(w));
      const usual = ['대여','예약','가족','종일'];
      const terms = query.filter(w=>!party || !usual.includes(w));
      let matches = questions.filter(q=>terms.every(w=>q.answer.includes(w)));
      // Broader topics such as returns apply to every model.
      if (!matches.length && terms.some(w=>['면허','환불','반납','후기','친절','나이'].includes(w))) {
        const general=terms.filter(w=>!['스쿠터','전기차','대여','예약'].includes(w));
        matches=questions.filter(q=>general.every(w=>q.answer.includes(w)));
      }
      // Prefer the actual seating question over answers mentioning several capacities.
      if (party) {
        const direct = matches.filter(q=>q.title.includes(party));
        if (direct.length) matches = direct;
        const vehicle = terms.find(w=>w==='전기차' || w==='스쿠터');
        const specific = vehicle && matches.filter(q=>q.title.includes(vehicle));
        if (specific?.length) matches = specific;
      }
      if (/(바이크|오토바이)/.test(raw) && !party) {
        const bikes = matches.filter(q=>q.title.includes('오토바이'));
        if (bikes.length) matches = bikes;
      }
      if (!party) {
        const topic = ['면허','반납','환불','후기','나이'].find(w=>terms.includes(w));
        const direct = topic && matches.filter(q=>q.title.includes(topic));
        if (direct?.length) matches = direct;
      }
      if (expanded) expanded.open=false;
      expanded = matches.length===1 ? matches[0].row : null;
      if (expanded) expanded.open=true;
      for (const q of questions) q.row.hidden=!matches.includes(q);
      for (const section of groups) section.hidden=!section.querySelector('details:not([hidden])');
      for (const chip of chips) chip.setAttribute('aria-pressed',String(chip.textContent===raw));
      if (seatGuide) {
        const size=party && party[0];
        const forGroup=matches.length && (size==='3' || size==='4');
        // Only show a multi-vehicle example for the matching party search.
        seatGuide.hidden=!forGroup && location.hash!=='#selection';
        for (const row of seatGuide.querySelectorAll('[data-party]')) row.hidden=!!forGroup && row.dataset.party!==size;
        // Reset a previously opened quote when the user changes their question.
        if (el('quote')) el('quote').open=false;
      }
      el('found').textContent=matches.length ? '질문 '+matches.length+'개' : '해당하는 질문이 없어요. 다른 단어로 찾아보세요.';
    }
    for (const chip of chips) chip.addEventListener('click',()=>{
      input.value = input.value.trim()===chip.textContent ? '' : chip.textContent;
      search();
    });
    input.addEventListener('input', search);
    search();
  }
  const config = JSON.parse(el('rental-data').textContent);
  const panel = el('quote');
  const companion = el('quote-fleet');
  const closed = day => config.closures.some(item=>item.date===day);
  const validDay = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && value >= kstDate() && Number.isFinite(Date.parse(value))
    && new Date(value+'T00:00:00Z').toISOString().slice(0,10) === value;
  const party = () => Number(document.querySelector('[name="guests"]:checked').value);
  const ride = () => document.querySelector('[name="model"]:checked').value;
  const date = el('ride-day');
  const models = Object.keys(config.vehicles);
  function quote({guests, model, day}) {
    if (!Number.isInteger(guests) || guests < 1 || guests > 4 || !models.includes(model) || !validDay(day)) {
      throw new Error('Choose 1–4 guests, coco/fami/open, and a valid use date (YYYY-MM-DD, today or later in Korea).');
    }
    if (closed(day)) throw new Error('Coconara is listed as closed on this date. Please select another date.');
    const cars = {};
    if (model === 'coco' || guests === 1) cars.coco = guests;
    else {
      cars[model] = Math.floor(guests / 2);
      if (guests % 2) cars.coco = 1;
    }
    const selected = Object.entries(cars).map(([id,count]) => ({id,count,...config.vehicles[id]}));
    const total = key => selected.reduce((sum,item)=>sum + item.count * item[key],0);
    const inSeason = day >= config.discountStart && day <= config.discountEnd;
    const lower = selected.reduce((sum,item)=>sum+item.count*(item.id==='coco'&&!inSeason?item.regular:item.discount),0);
    const discountModels = selected.filter(v=>v.id!=='coco'||inSeason).map(v=>v.name);
    return {
      day, guests, vehicles:selected.map(({id,name,count,style,limit})=>({id,name,count,style,limit})),
      drivers:selected.reduce((n,v)=>n+v.count,0), currency:'KRW', regular:total('regular'),
      limitedIfAvailable:discountModels.length ? lower : null, discountModels, cocoDiscountPeriod:[config.discountStart,config.discountEnd], terms:config.discountTerms,
      pricingDate:config.checkedAt, conditions:config.conditions,
      bookingEnabled:false,
      nextStep:'예약 준비 중입니다. 선택한 조건의 예상 요금을 확인할 수 있습니다. 실제 예약이나 결제는 진행되지 않습니다.',
      link:config.quoteUrl+'#selection~'+[day,guests,selected[0].id].join('~')
    };
  }
  const api={quote,validDay,closed,kstDate,money,config};
  if (!el('rental-calculator')) {
    window.cocoReservation?.(api);
    return;
  }
  // Only explicit, strictly typed fragments are accepted. The fragment isn't sent to
  // the web server. Do not append this data to the Smart Store or inquiry URLs.
  const share = el('copy-quote');
  const feedback = el('copy-result');
  const manual = el('manual-quote');
  let lastQuote = '', activeQuote = null;
  function publishQuote(q) {
    if (!share) return;
    const key=q ? [q.day,q.guests,q.vehicles[0].id].join('~') : '';
    if (lastQuote!==key) {
      manual.hidden = true;
      manual.value = '';
      feedback.textContent = '';
    }
    lastQuote=key;
    activeQuote=q;
    share.hidden=false;
    share.disabled=!q;
  }
  function asText(q) {
    const prices=['정상가 합계 '+money(q.regular)];
    if (q.limitedIfAvailable!=null) prices.push((q.discountModels.length<q.vehicles.length ? q.discountModels[0]+'만 할인 시 ' : '한정 할인 적용 시 ')+money(q.limitedIfAvailable)+' (잔여 옵션에 따라 달라요)');
    return ['코코나라 · 우도 종일 대여 예상 요금',q.day+' · '+q.guests+'명',
      q.vehicles.map(v=>v.name+' '+v.count+'대').join(' + ')+' · 운전자 '+q.drivers+'명 필요',
      ...prices, '하우목동항 도보 1분 · 마지막 배 1시간 전 반납',
      '예약 준비 중 · 요금 미리보기입니다. 실제 예약이나 결제는 진행되지 않아요.',
      q.link
    ].join('\n');
  }
  share?.addEventListener('click',async ()=>{
    if (!activeQuote) return;
    if (!validDay(activeQuote.day)) {refresh();return;}
    const key=lastQuote, text=asText(activeQuote);
    try {
      await navigator.clipboard.writeText(text);
      if (key===lastQuote && !events.signal?.aborted) {
        manual.hidden=true;
        feedback.textContent='요금과 다시 볼 링크를 복사했어요. 일행에게 붙여넣어 주세요.';
      }
    } catch {
      if (key!==lastQuote || events.signal?.aborted) return;
      manual.value=text;
      manual.hidden=false;
      feedback.textContent='아래 내용을 선택해서 복사해 주세요.';
      manual.focus();
      manual.select();
    }
  });
  function vehicleImage(v, lazy) {
    const [file,w,h] = config.art[v.id];
    const img = new Image(w,h);
    if (lazy) img.loading='lazy';
    img.src='/assets/'+file+'.webp';
    img.alt=v.name+' '+v.style+' 일러스트';
    return img;
  }
  function showFleet(q) {
    if (!companion || !panel.open) return;
    companion.hidden = !q;
    if (!q) return;
    const key = q.vehicles.map(v => v.id+v.count).join('+');
    if (companion.dataset.key === key) return;
    companion.dataset.key = key;
    const options = q.vehicles.map(v=>{
      const row=document.createElement('div'), picture=vehicleImage(v, true);
      const name=document.createElement('b'), info=document.createElement('span');
      name.textContent=v.name+' '+v.count+'대';
      info.textContent=v.limit;
      row.append(picture,name,info);
      return row;
    });
    const note=document.createElement('p');
    note.textContent='차량 일러스트 · 동승자 조건은 예약 전에 매장에 확인해 주세요.';
    companion.replaceChildren(...options,note);
  }
  function paint(q) {
    publishQuote(q);
    el('day-error').hidden = true;
    el('estimate').hidden = false;
    el('cars').textContent = q.vehicles.map(v => v.name+' '+v.count+'대').join(' + ');
    el('drivers').textContent = '운전자 '+ q.drivers +'명 필요';
    const discounted = q.limitedIfAvailable !== null;
    el('amount-label').textContent = discounted ? q.discountModels.length < q.vehicles.length ? q.discountModels[0]+'만 할인 시' : '한정 할인 적용 시' : '정상가 합계';
    el('amount').textContent = money(discounted ? q.limitedIfAvailable : q.regular);
    el('regular').textContent = discounted
      ? '정상가 합계 ' + money(q.regular) + ' · 선착순 한정 수량'
      : '코코 한정 할인 기간 외';
    if (preview?.open) describe(q);
    showFleet(q);
    const stage = el('scene-car');
    if (!stage) return;
    const ids = q.vehicles.map(v=>v.id).join('+');
    const caption = el('model-caption');
    const first=q.vehicles[0];
    if (caption) caption.textContent = q.vehicles.length > 1
      ? el('cars').textContent
      : (first.count>1 ? el('cars').textContent : first.name)+' · '+first.style;
    if (stage.dataset.ids === ids) return;
    stage.dataset.ids = ids;
    stage.replaceChildren(...q.vehicles.map(v=>vehicleImage(v)));
    window.islandReveal?.(stage,'ride');
  }
  // Local review only. No form, contact details or submission handler.
  const openPreview = el('preview-open');
  const preview = el('rental-preview');
  function describe(q) {
    el('preview-date').textContent = new Intl.DateTimeFormat('ko-KR', {
      dateStyle:'full',timeZone:'Asia/Seoul'
    }).format(new Date(q.day));
    el('preview-count').textContent = q.guests+'명 · 운전자 '+q.drivers+'명 필요';
    el('preview-model').textContent = q.vehicles.map(v=>v.name+' '+v.count+'대').join(' + ');
    el('preview-base').textContent = money(q.regular);
    el('preview-sale').hidden = q.limitedIfAvailable == null;
    el('preview-label').textContent = el('amount-label').textContent;
    el('preview-discount').textContent = q.limitedIfAvailable == null ? '' : money(q.limitedIfAvailable);
    el('preview-limits').textContent = q.vehicles.map(v=>v.name+' '+v.limit).join(' · ');
  }
  if (openPreview && typeof preview?.showModal==='function') {
    openPreview.hidden=false;
    openPreview.addEventListener('click',()=>{
      refresh();
      if (!activeQuote) return;
      describe(activeQuote);
      preview.showModal();
    });
    el('preview-close').addEventListener('click',()=>preview.close());
    el('preview-edit').addEventListener('click',()=>{
      preview.close();
      const trigger=el('month-open');
      if (trigger && !el('day-strip').hidden) trigger.focus();
      else date.focus();
    });
    preview.addEventListener('click',event=>{
      if(event.target!==preview)return;
      const rect=preview.getBoundingClientRect();
      if(event.clientX<rect.left||event.clientX>rect.right||
         event.clientY<rect.top||event.clientY>rect.bottom)preview.close();
    });
  }
  const calculator = el('rental-calculator');
  function refresh() {
    checkSale();
    date.min = kstDate();
    const solo = party() === 1;
    for (const radio of calculator.querySelectorAll('[name="model"]')) {
      radio.disabled = solo && radio.value !== 'coco';
    }
    if (solo) calculator.querySelector('[value="coco"]').checked = true;
    const invalidDay = closed(date.value) || !validDay(date.value);
    date.setAttribute('aria-invalid',String(invalidDay));
    if (openPreview) openPreview.disabled = invalidDay;
    syncReservation?.(!invalidDay);
    if (invalidDay && preview?.open) preview.close();
    if (invalidDay) {
      publishQuote(null);
      const scene = el('scene-car');
      if (scene) {
        const current = config.vehicles[ride()];
        scene.dataset.ids = ride();
        scene.replaceChildren(vehicleImage({id:ride(), ...current}));
        const caption = el('model-caption');
        if (caption) caption.textContent = current.name+' · '+current.style;
      }
      showFleet(null);
      el('day-error').hidden = false;
      el('day-error').textContent = closed(date.value) ? '네이버 플레이스에 휴무로 표시된 날이에요. 다른 날짜를 골라 주세요.' : '이용일은 오늘부터 선택할 수 있어요.';
      el('estimate').hidden = true;
      return;
    }
    paint(quote({guests:party(),model:ride(),day:date.value}));
  }
  const fragment = () => /^#selection~(\d{4}-\d{2}-\d{2})(?:~([1-4])~(coco|open|fami))?$/.exec(window.location?.hash || '');
  function readSelection() {
    const match=fragment();
    if (!match || !Number.isFinite(Date.parse(match[1])) || new Date(match[1]).toISOString().slice(0,10)!==match[1]) return false;
    date.value=match[1];
    if (match[2]) {
      calculator.querySelector('[name="guests"][value="'+match[2]+'"]').checked=true;
      calculator.querySelector('[name="model"][value="'+match[3]+'"]').checked=true;
      calculator.dataset.partyChosen='yes';
      delete calculator.dataset.lastModel;
    }
    return true;
  }
  const shared=readSelection();
  let followingShare=shared;
  if (!date.value) {
    let day=Date.now()+86400000;
    while (closed(kstDate(day))) day+=86400000;
    date.value=kstDate(day);
  }
  let activeGroupButton;
  // Keep the price table and shop photos useful before the visitor opens the calculator.
  if (panel) {
    panel.addEventListener('toggle', () => {
      if (!panel.open) {
        if (companion) companion.hidden = true;
        if (activeGroupButton && document.activeElement!==input &&
            (document.activeElement===document.body || panel.contains(document.activeElement))) {
          activeGroupButton.focus();
        }
        activeGroupButton=null;
        return;
      }
      refresh();
      const rect = panel.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight - 84) panel.scrollIntoView({block:'start'});
    },events);
  }
  function openQuote(fromGroup=false) {
    // A shared quote or a model tool should always be visible, even after filtering questions.
    if (!fromGroup) activeGroupButton=null;
    if (input && !fromGroup && input.value) {
      input.value='';
      input.dispatchEvent(new Event('input'));
    }
    if (input) el('selection').hidden=false;
    panel.open = true;
    showFleet(activeQuote);
    if (input) panel.querySelector('summary').focus({preventScroll:true});
    panel.scrollIntoView({block:'start'});
  }
  const reveal = ()=>{
    if (panel) {openQuote();return;}
    const picker=el('selection');
    if (!picker) return;
    const stage=picker.closest('.first-stop');
    // Show both the vehicle and the quote when they fit above the mobile reservation bar.
    const space=window.innerHeight-104;
    if (stage && stage.offsetHeight>0 && stage.offsetHeight<=space) {
      if (stage.getBoundingClientRect().top<0 || stage.getBoundingClientRect().bottom>space) stage.scrollIntoView({block:'start'});
    } else picker.scrollIntoView({block:'start'});
  };
  if (shared || (panel && window.location.hash==='#quote')) {
    if (window.udoPage) window.udoPage.ready(reveal);
    else window.addEventListener('load',reveal,{once:true});
  }
  window.addEventListener('hashchange',()=>{
    followingShare=readSelection();
    if (followingShare) {refresh();reveal();}
    else if (panel && window.location.hash==='#quote') openQuote();
  },events);
  // Keep a link received from a friend in sync if the recipient edits a valid quote.
  function syncFragment() {
    if (!followingShare) return;
    const next=activeQuote ? '#selection~'+lastQuote : validDay(date.value) ? '#selection~'+date.value : '#selection';
    if (window.location.hash!==next) history.replaceState(null,'',next);
  }
  if (input && panel) {
    // The collapsed panel is replaced by the two inline buttons. When closing a
    // shared estimate, move focus back to a visible action, including on keyboard.
    panel.querySelector('summary').addEventListener('click',()=>{
      if (!panel.open || activeGroupButton) return;
      activeGroupButton=document.querySelector('.group-package:not([hidden]) button');
    });
    // Choose a group in one tap without changing the date or sending the party to Naver.
    for (const row of document.querySelectorAll('.group-package[data-party]')) {
      const button=row.querySelector('button');
      button.hidden=false;
      button.addEventListener('click',()=>{
        const count=row.dataset.party;
        calculator.querySelector('[name="guests"][value="'+count+'"]').checked=true;
        if (ride()==='coco') calculator.querySelector('[name="model"][value="fami"]').checked=true;
        delete calculator.dataset.lastModel;
        refresh();
        syncFragment();
        activeGroupButton=button;
        openQuote(true);
      });
    }
  }
  date.addEventListener('change',()=>{ refresh(); syncFragment(); });
  calculator.addEventListener('input', event=>{
    if (event.target.name==='guests' && party()===1) calculator.dataset.lastModel=ride();
    if (event.target.name==='guests' && party()>1 && calculator.dataset.lastModel) {
      calculator.querySelector('[value="'+calculator.dataset.lastModel+'"]').checked=true;
      delete calculator.dataset.lastModel;
    }
    refresh();
    syncFragment();
  });
  const syncReservation=window.cocoReservation?.({...api,reveal,current(){refresh();return activeQuote;}});
  window.addEventListener('pageshow', refresh, events);
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) refresh(); }, events);
  refresh();
  calculator.disabled = false;
  window.islandTool?.({
    name:'compare_udo_rentals',
    description:'Calculate and display an indicative day rental in KRW at Coconara, Udo. 1 uses one Coco. For 2–4 guests choose one scooter each or two-seat pairs with an extra scooter for 3. No availability check or reservation.',
    inputSchema:{type:'object',additionalProperties:false,required:['guests','model','day'],properties:{
      guests:{type:'integer',minimum:1,maximum:4},model:{type:'string',enum:models,description:'coco scooter, fami tandem car, open side-by-side'},
      day:{type:'string',description:'Rental day, YYYY-MM-DD in Korea'}
    }},
    async execute(args){
      if (!args || Object.keys(args).some(k=>!['guests','model','day'].includes(k))) throw new Error('Unexpected fields');
      const result=quote(args);
      calculator.querySelector('[name="guests"][value="'+args.guests+'"]').checked=true;
      calculator.querySelector('[name="model"][value="'+args.model+'"]').checked=true;
      delete calculator.dataset.lastModel;
      calculator.dataset.partyChosen='yes';
      date.value=args.day;
      refresh();
      syncFragment();
      reveal();
      return result;
    }
  });
})();
