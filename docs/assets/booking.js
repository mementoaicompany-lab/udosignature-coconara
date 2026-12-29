/* Date and fleet selection. The cart and quote functions are shared on every page. */
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const dateAt = (day,n) => new Date(Date.parse(day) + 86400000*n).toISOString().slice(0,10);
  function button(text,day) {
    const node = document.createElement('button');
    node.type = 'button';
    node.textContent = text;
    node.dataset.day = day;
    return node;
  }
  function calendar({kstDate,closed,validDay,label},choose) {
    const grid = el('booking-grid'), prev = el('booking-prev'), next = el('booking-next');
    let shown, selected, drawnOn;
    function draw(day,focusDay) {
      shown = day.slice(0,7) + '-01';
      const [year,month] = shown.split('-').map(Number);
      const today = kstDate();
      drawnOn = today;
      el('booking-month-label').textContent = year+'년 '+month+'월';
      prev.disabled = shown <= today;
      next.disabled = shown === '9999-12-01';
      const days = new Date(Date.UTC(year,month,0)).getUTCDate();
      const nodes = [];
      for (let n=1;n<=days;n++) {
        const value = dateAt(shown,n-1);
        const b = button(n,value);
        b.disabled = value < today || closed(value);
        b.className = ['sunday','','','','','','saturday'][new Date(value).getUTCDay()];
        b.setAttribute('aria-pressed',String(!b.disabled && value === selected));
        const tag = closed(value) ? '휴무' : value === today ? '오늘' : '';
        if (value === today) b.setAttribute('aria-current','date');
        b.setAttribute('aria-label',label(value)+(tag?' '+tag:''));
        if (tag) {
          const small = document.createElement('small');
          small.textContent = tag;
          b.append(small);
        }
        nodes.push(b);
      }
      nodes[0].style.gridColumnStart = String(new Date(shown).getUTCDay()+1);
      const target = nodes.find(b => !b.disabled && b.dataset.day === (focusDay || selected))
        || nodes.find(b => !b.disabled);
      for (const b of nodes) b.tabIndex = b===target ? 0 : -1;
      grid.replaceChildren(...nodes);
      if (focusDay) target?.focus();
    }
    grid.addEventListener('click',event => {
      const b = event.target.closest('button');
      if (!b || !validDay(b.dataset.day)) return;
      choose(b.dataset.day);
    });
    grid.addEventListener('keydown',event => {
      const delta = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[event.key];
      if (!delta || !event.target.dataset.day) return;
      event.preventDefault();
      let day = dateAt(event.target.dataset.day,delta);
      while (closed(day)) day = dateAt(day,Math.sign(delta));
      if (validDay(day)) draw(day,day);
    });
    prev.onclick = () => draw(dateAt(shown,-1));
    next.onclick = () => draw(dateAt(shown,31));
    el('booking-reset').onclick = () => draw(kstDate());
    return day => {
      selected = day;
      if (!shown || !day || drawnOn !== kstDate() || !day.startsWith(shown.slice(0,7))) {
        draw(day || kstDate());
        return;
      }
      for (const b of grid.children) {
        b.disabled = !validDay(b.dataset.day);
        const match = day === b.dataset.day && !b.disabled;
        b.setAttribute('aria-pressed',String(match));
        b.tabIndex = match ? 0 : -1;
      }
    };
  }

  window.cocoBooking = (api,basket) => {
    const {config,models,maxUnits,validDay,kstDate,label,unit,money,quote,events} = api;
    const page = el('booking');
    if (!page) return;
    const copy = el('booking-copy'), add = el('basket-add');
    const feedback = el('booking-feedback'), manual = el('booking-manual');
    let day = dateAt(kstDate(),1), active, shared = false;
    while (api.closed(day)) day = dateAt(day,1);
    const controls = {};
    for (const id of models) {
      const v = config.vehicles[id];
      const row = el('booking-option').content.firstElementChild.cloneNode(true);
      const tick = row.querySelector('input[type=checkbox]');
      const field = row.querySelector('input[type=number]');
      const [minus,plus] = row.querySelectorAll('button');
      const img = row.querySelector('img');
      const [file,w,h] = config.art[id];
      img.src = '/assets/' + file + '.webp';
      img.width = w; img.height = h;
      img.alt = v.name + ' 차량 일러스트';
      row.querySelector('.booking-model b').textContent = v.name;
      row.querySelector('.booking-model b+span').textContent = {
        fami:'2인승 · 앞뒤로', open:'2인승 · 나란히', coco:'1인승 · 스쿠터'
      }[id];
      tick.id = 'book-' + id;
      tick.setAttribute('aria-label',v.name+' 선택');
      field.id = 'units-' + id;
      field.setAttribute('aria-label',v.name+' 대수');
      field.max = String(maxUnits);
      minus.setAttribute('aria-label',v.name+' 한 대 빼기');
      plus.setAttribute('aria-label',v.name+' 한 대 추가');
      const update = n => { field.value = n; render(); };
      tick.onchange = () => update(tick.checked ? 1 : 0);
      minus.onclick = () => update(Math.max(0,Math.min(maxUnits,Math.trunc(Number(field.value))-1)));
      plus.onclick = () => update(Math.min(maxUnits,Math.max(0,Math.trunc(Number(field.value)))+1));
      field.oninput = () => render();
      field.onchange = () => {
        if (!field.value && !field.validity.badInput) update(0);
        else render();
      };
      controls[id] = {tick,field,minus,plus,normal:row.querySelector('s'),actual:row.querySelector('strong')};
      el(id).append(row);
    }
    const setDay = calendar(api, chosen => {
      day = chosen; setDay(day); render();
    });
    function fill(counts) {
      for (const id of models) controls[id].field.value = counts[id] || 0;
    }
    function render() {
      const counts = {};
      let invalid = false;
      for (const id of models) {
        const {tick,field,minus,plus,normal,actual} = controls[id];
        const count = field.valueAsNumber;
        counts[id] = count;
        const bad = !Number.isInteger(count) || count < 0 || count > maxUnits;
        field.setAttribute('aria-invalid',String(bad));
        invalid ||= bad;
        tick.checked = count > 0;
        minus.disabled = !count || count < 0;
        plus.disabled = count >= maxUnits;
        const price = unit(id,day);
        const regular = config.vehicles[id].regular;
        normal.hidden = price === regular;
        normal.textContent = money(regular);
        actual.textContent = money(price);
        tick.setAttribute('aria-label',config.vehicles[id].name+' 선택, 1대 '+money(price)+(price < regular?' 할인 시':''));
      }
      const q = quote({day,quantities:counts});
      if (q?.link !== active?.link) {
        feedback.textContent=''; manual.value=''; manual.hidden=true;
      }
      active = q;
      el('booking-terms').textContent = '1대 기준 · 할인은 선착순 한정 수량이에요.' +
        (unit('coco',day) < config.vehicles.coco.regular
          ? ' 코코 할인은 '+config.discountEnd.replaceAll('-','.')+' 이용분까지예요.'
          : ' 이 날짜는 코코 정상가가 적용돼요.');
      copy.disabled = add.disabled = !q;
      el('booking-estimate').hidden = !q;
      const error = el('booking-error');
      error.hidden = !!q;
      if (!q) {
        error.textContent = !validDay(day) ? '이용할 수 없는 날짜예요. 달력에서 다른 날을 골라 주세요.'
          : invalid ? '차종별로 0~'+maxUnits+' 사이의 정수를 입력해 주세요.' : '차량을 한 대 이상 선택해 주세요.';
        return;
      }
      el('booking-date').textContent = label(day);
      el('booking-count').textContent = '총 '+q.drivers+'대 · 운전자 '+q.drivers+'명 필요';
      el('book-regular').textContent = money(q.regular);
      el('book-saving').textContent = '−'+money(q.saving);
      const percent = 100 * q.saving / q.regular;
      el('booking-percent').textContent = (Number.isInteger(percent) ? '' : '약 ') + Math.round(percent) + '%';
      el('booking-discount').hidden = el('booking-base').hidden = !q.saving;
      el('booking-amount-label').textContent = q.saving ? '할인 시 예상 결제금액' : '예상 결제금액';
      el('book-amount').textContent = money(q.estimated);
      if (shared && location.hash !== new URL(q.link).hash) history.replaceState(history.state,'',new URL(q.link).hash);
    }
    function restore() {
      const hash = location.hash.slice(1) || new URLSearchParams(location.search).get('model');
      const fleet = /^fleet~(\d{4}-\d{2}-\d{2})~(\d{1,2})~(\d{1,2})~(\d{1,2})$/.exec(hash);
      const old = /^selection~(\d{4}-\d{2}-\d{2})(?:~([1-4])~(fami|open|coco))?$/.exec(hash);
      shared = false;
      if (models.includes(hash)) fill({[hash]:1});
      else if (fleet || old) {
        const when = (fleet || old)[1];
        if (!api.isDate(when)) return;
        const counts = fleet ? api.quantities(Object.fromEntries(models.map((id,i)=>[id,Number(fleet[i+2])])))
          : old[2] ? api.legacy(Number(old[2]),old[3]) : {fami:1};
        if (!counts) return;
        day = when; shared = true;
        fill(counts);
      } else return;
      setDay(validDay(day) ? day : '');
      render();
    }
    function asText(q) {
      const cars = q.vehicles.map(v => v.name+' '+v.count+'대').join(' + ');
      return ['코코나라 종일 대여 · '+label(q.day),cars+' · 운전자 '+q.drivers+'명 필요',
        '정상가 '+money(q.regular),
        ...(q.saving ? ['한정 할인 시 '+money(q.estimated)+' ('+money(q.saving)+' 절약)'] : []),
        '선착순 할인 수량에 따라 실제 금액이 달라질 수 있어요.',
        '예약 준비 중 · 실제 예약이나 결제가 진행되지 않은 예상 요금입니다.',q.link].join('\n');
    }
    copy.onclick = async () => {
      render();
      if (!active) return;
      const text = asText(active), link = active.link;
      try {
        await navigator.clipboard.writeText(text);
        if (events.signal?.aborted || active?.link !== link) return;
        manual.hidden = true;
        feedback.textContent = '요금과 선택한 일정의 링크를 복사했어요.';
      } catch {
        if (events.signal?.aborted || active?.link !== link) return;
        feedback.textContent = '아래 내용을 복사해 주세요.';
        manual.value = text;
        manual.hidden = false;
        manual.focus(); manual.select();
      }
    };
    if (basket) {
      add.hidden = false;
      add.onclick = () => {render(); if (active) basket.add(active);};
    }
    fill({fami:1});
    setDay(day);
    restore();
    render();
    page.hidden = false;
    el('booking-fallback').hidden = true;
    window.addEventListener('hashchange',restore,events);
    window.islandTool?.({
      name:'compare_udo_rentals',
      description:'Estimate day rental at Coconara in KRW. Supply a date in Korea and at least one vehicle. Fami and Open seat two, Coco seats one. No availability check, reservation or payment.',
      inputSchema:{type:'object',additionalProperties:false,required:['day','quantities'],properties:{
        day:{type:'string',description:'Rental day, YYYY-MM-DD in Korea'},
        quantities:{type:'object',additionalProperties:false,minProperties:1,
          properties:Object.fromEntries(models.map(id => [id,{type:'integer',minimum:0,maximum:maxUnits}]))}
      }},
      async execute(input) {
        if (!input || Object.keys(input).some(key => !['day','quantities'].includes(key)) || !quote(input))
          throw Error('Choose a valid open date and at least one vehicle.');
        day = input.day; fill(input.quantities); setDay(day); render();
        page.scrollIntoView({block:'start'});
        return active;
      }
    });
    return {refresh(){ setDay(validDay(day) ? day : ''); render(); }};
  };
  window.udoPage?.dispose(() => { delete window.cocoBooking; });
})();
