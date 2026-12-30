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
  // The fragment contains a single-day training snapshot, never a reservation or a live feed.
  function deskSnapshot(isDate) {
    const match = /^#desk-preview=([1-9]\d{3}-\d{2}-\d{2}),(\d{1,3}),(\d{1,3}),(\d{1,3})$/.exec(location.hash);
    if (!match || !isDate(match[1])) return null;
    const [,day,coco,fami,open] = match;
    return {day,remaining:{coco:Number(coco),fami:Number(fami),open:Number(open)}};
  }
  function calendar({kstDate,closed,validDay,label},choose,lockedDay) {
    const grid = el('booking-grid'), prev = el('booking-prev'), next = el('booking-next');
    let shown, selected, drawnOn, lock;
    function draw(day,focusDay) {
      shown = day.slice(0,7) + '-01';
      const [year,month] = shown.split('-').map(Number);
      const today = kstDate();
      drawnOn = today;
      lock = lockedDay();
      el('booking-month-label').textContent = year+'년 '+month+'월';
      el('booking-reset').hidden = !!lock;
      prev.disabled = !!lock || shown <= today;
      next.disabled = !!lock || shown === '9999-12-01';
      const days = new Date(Date.UTC(year,month,0)).getUTCDate();
      const nodes = [];
      for (let n=1;n<=days;n++) {
        const value = dateAt(shown,n-1);
        const b = button(n,value);
        b.disabled = value < today || closed(value) || (!!lock && value !== lock);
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
      if (!b || b.disabled || !validDay(b.dataset.day)) return;
      choose(b.dataset.day);
    });
    grid.addEventListener('keydown',event => {
      const delta = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[event.key];
      if (lock || !delta || !event.target.dataset.day) return;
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
      if (!shown || !day || lock !== lockedDay() || drawnOn !== kstDate() || !day.startsWith(shown.slice(0,7))) {
        draw(lockedDay() || day || kstDate());
        return;
      }
      for (const b of grid.children) {
        b.disabled = !validDay(b.dataset.day) || (!!lock && b.dataset.day !== lock);
        const match = day === b.dataset.day && !b.disabled;
        b.setAttribute('aria-pressed',String(match));
        b.tabIndex = match ? 0 : -1;
      }
    };
  }

  // Keep the rules readable inline when native dialogs aren't available.
  function setupLimits(events) {
    const rules = el('ride-rules'), dialog = document.createElement('dialog');
    if (!rules || typeof dialog.showModal !== 'function') return;
    const links = [...document.querySelectorAll('a[href="#ride-rules"]')];
    const close = rules.querySelector('.sheet-close');
    dialog.id = 'limit-dialog';
    dialog.className = 'rental-sheet';
    dialog.setAttribute('aria-labelledby', 'ride-limits');
    rules.before(dialog);
    rules.removeAttribute('tabindex');
    dialog.append(rules);
    close.hidden = false;
    close.autofocus = true;
    function open(link) {
      if (dialog.open) return;
      link?.focus({preventScroll:true});
      dialog.showModal();
      dialog.scrollTop = 0;
    }
    for (const link of links) {
      link.setAttribute('aria-haspopup', 'dialog');
      link.setAttribute('aria-controls', dialog.id);
      link.addEventListener('click', e => {
        if (e.ctrlKey || e.shiftKey || e.metaKey || e.altKey || e.button) return;
        e.preventDefault();
        open(link);
      });
    }
    close.onclick = () => dialog.close();
    dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
    const deepLink = () => ['#ride-rules','#conditions'].includes(location.hash);
    dialog.onclose = () => {
      if (deepLink() && dialog.isConnected) history.replaceState(history.state,'',location.pathname+location.search);
    };
    function fromLink() {
      if (deepLink()) {
        links[0]?.scrollIntoView({block:'center',behavior:'instant'});
        open(links[0]);
      } else if (dialog.open) dialog.close();
    }
    window.addEventListener('hashchange',fromLink,events);
    if (window.udoPage) {
      window.udoPage.ready(fromLink);
      window.udoPage.dispose(() => { if (dialog.open) dialog.close(); });
    } else fromLink();
  }

  window.cocoBooking = (api,basket) => {
    const {config,models,maxUnits,validDay,kstDate,label,unit,money,quote,events} = api;
    const page = el('booking');
    if (!page) return;
    const reserve = el('booking-reserve'), add = el('basket-add');
    const review = el('booking-review'), reviewAdd = el('review-add');
    const normalBoarding = api.boardingField(el('booking-boarding'),'booking');
    let boarding = normalBoarding, desk = null, normalSelection;
    el('booking-ferry').onclick = () => boarding.focus();
    const closeReview = () => { if (review.open) review.close(); };
    let day = dateAt(kstDate(),1), active, shared = false;
    while (api.closed(day)) day = dateAt(day,1);
    const controls = {};
    let previewModel;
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
      row.querySelector('.booking-seats').textContent = {
        fami:'2인승 · 앞뒤로', open:'2인승 · 나란히', coco:'1인승 · 스쿠터'
      }[id];
      const limit = row.querySelector('.booking-limit');
      limit.id = 'limits-' + id;
      limit.querySelector('span').textContent = v.limit.replace(/ 이용 제한$/, '');
      for (const input of [tick,field,minus,plus]) input.setAttribute('aria-describedby',limit.id);
      tick.id = 'book-' + id;
      tick.setAttribute('aria-label',v.name+' 선택');
      field.id = 'units-' + id;
      field.setAttribute('aria-label',v.name+' 대수');
      field.max = String(maxUnits);
      minus.setAttribute('aria-label',v.name+' 한 대 빼기');
      plus.setAttribute('aria-label',v.name+' 한 대 추가');
      const update = n => { field.value = n; previewModel = id; render(); };
      tick.onchange = () => update(tick.checked ? 1 : 0);
      minus.onclick = () => update(Math.max(0,Math.min(Number(field.max),Math.trunc(Number(field.value))-1)));
      plus.onclick = () => update(Math.min(Number(field.max),Math.max(0,Math.trunc(Number(field.value)))+1));
      field.oninput = () => { previewModel = id; render(); };
      field.onchange = () => {
        if (!field.value && !field.validity.badInput) update(0);
        else render();
      };
      controls[id] = {tick,field,minus,plus,stock:row.querySelector('.desk-stock'),normal:row.querySelector('s'),actual:row.querySelector('strong')};
      el(id).append(row);
    }
    const coco = el('coco'), offer = el('coco-offer');
    coco.querySelector('.booking-option').prepend(offer);
    const through = offer.querySelector('time');
    through.dateTime = config.discountEnd;
    through.textContent = config.discountEnd.replaceAll('-','.')+' 이용분까지';
    // Stamp each pass once on entry, staggering cards that appear together.
    // Keep the existing seasonal price animation independent of selection changes.
    if (window.IntersectionObserver) {
      const visible = new IntersectionObserver(entries => {
        for (const {target,intersectionRatio} of entries) {
          const inView = intersectionRatio >= 0.35;
          if (target === coco) target.classList.toggle('in-view',inView);
          if (!inView || target.classList.contains('stamped')) continue;
          target.classList.add('stamped');
          if (target !== coco) visible.unobserve(target);
        }
      }, {threshold:0.35});
      for (const id of models) visible.observe(el(id));
      window.udoPage?.dispose(() => visible.disconnect());
    } else coco.classList.add('in-view');
    const setDay = calendar(api, chosen => {
      day = chosen; setDay(day); render();
    }, () => desk?.day);
    function fill(counts) {
      previewModel = null;
      for (const id of models) controls[id].field.value = counts[id] || 0;
    }
    function receipt(q, section, prices) {
      el(section+'date').textContent = label(q.day);
      el(section+'count').textContent = '총 '+q.drivers+'대 · 운전자 '+q.drivers+'명 필요';
      const ferry = el(section+'ferry'), time = boarding.value();
      ferry.textContent = time === null ? '시각 선택' : api.boardingLabel(time);
      if (section === 'booking-') {
        const action = time === null ? '선택' : '수정, 현재 '+ferry.textContent;
        ferry.setAttribute('aria-label','하우목동항행 배 탑승 예상 시각 '+action);
      }
      el(section+'discount').hidden = el(section+'base').hidden = !q.saving;
      el(section+'amount-label').textContent = q.saving ? '할인 시 예상 결제금액' : '예상 결제금액';
      el(prices+'regular').textContent = money(q.regular);
      el(prices+'saving').textContent = '−'+money(q.saving);
      el(prices+'amount').textContent = money(q.estimated);
    }
    function render() {
      const counts = {};
      const unavailable = desk && !validDay(desk.day);
      let invalid = false;
      for (const id of models) {
        const {tick,field,minus,plus,normal,actual,stock} = controls[id];
        const remaining = desk?.remaining[id];
        const cap = unavailable ? 0 : Math.min(maxUnits,remaining ?? maxUnits);
        if (desk) {
          stock.textContent = unavailable ? (api.closed(day) ? '휴무' : '지난 날짜')
            : !remaining ? '매진 · 잔여 0대' : '잔여 '+remaining+'대';
        }
        field.max = String(cap);
        tick.disabled = field.disabled = cap === 0;
        const count = field.valueAsNumber;
        counts[id] = count;
        const bad = !Number.isInteger(count) || count < 0 || count > cap;
        field.setAttribute('aria-invalid',String(bad));
        invalid ||= bad;
        tick.checked = count > 0;
        minus.disabled = !cap || !count || count < 0;
        plus.disabled = !cap || count >= cap;
        const price = unit(id,day);
        const regular = config.vehicles[id].regular;
        normal.hidden = price === regular;
        normal.textContent = money(regular);
        actual.textContent = money(price);
        tick.setAttribute('aria-label',config.vehicles[id].name+' 종일권 선택, 1대 '+money(price)+(price < regular?' 할인 시':''));
      }
      // Keep the last chosen model in the scene for mixed reservations.
      if (!(counts[previewModel] > 0)) previewModel = models.find(id => counts[id] > 0);
      page.dataset.preview = previewModel || '';
      const q = invalid || (desk && desk.day !== day) ? null : quote({day,quantities:counts});
      const changed = review.open && q?.link !== active?.link;
      if (changed) closeReview();
      active = q;
      const special = !controls.coco.tick.disabled && !controls.coco.normal.hidden && validDay(day);
      offer.hidden = !special;
      coco.classList.toggle('special',special);
      if (special) controls.coco.tick.setAttribute('aria-label',
        '코코 종일권 선택, 기간 한정 특가 1대 '+controls.coco.actual.textContent+', '+through.textContent);
      reserve.disabled = !q;
      add.disabled = !!desk || !q;
      el('booking-estimate').hidden = !q;
      const error = el('booking-error');
      error.hidden = !!q;
      if (!q) {
        error.textContent = unavailable ? '휴무일이거나 지난 날짜여서 차량을 선택할 수 없어요.'
          : desk && !Object.values(desk.remaining).some(Boolean) ? '선택한 날짜의 모든 차종이 매진됐어요.'
          : desk && invalid ? '차종별 잔여 대수 안에서 정수로 입력해 주세요. 한 번에 차종별 최대 99대까지 선택할 수 있어요.'
          : !validDay(day) ? '이용할 수 없는 날짜예요. 달력에서 다른 날을 골라 주세요.'
          : invalid ? '차종별로 0~'+maxUnits+' 사이의 정수를 입력해 주세요.' : '차량을 한 대 이상 선택해 주세요.';
        if (changed) error.focus();
        return;
      }
      receipt(q,'booking-','book-');
      const percent = 100 * q.saving / q.regular;
      el('booking-percent').textContent = (Number.isInteger(percent) ? '' : '약 ') + Math.round(percent) + '%';
      if (shared && location.hash !== new URL(q.link).hash) history.replaceState(history.state,'',new URL(q.link).hash);
    }
    function switchPreview(next) {
      const enabled = !!next;
      closeReview();
      if (!desk) {
        normalSelection = {day,counts:Object.fromEntries(models.map(id => [id,controls[id].field.value]))};
      }
      desk = next;
      boarding.field.remove();
      if (enabled) {
        if (el('rental-basket').open) el('rental-basket').close();
        boarding = api.boardingField(el('booking-boarding'),'booking');
        day = desk.day;
        el('desk-date').textContent = label(day);
        const first = models.find(id => desk.remaining[id] > 0);
        fill(first && validDay(day) ? {[first]:1} : {});
      } else {
        boarding = normalBoarding;
        el('booking-boarding').prepend(boarding.field);
        day = normalSelection.day;
        fill(normalSelection.counts);
        normalSelection = null;
      }
      el('desk-preview').hidden = el('desk-note').hidden = el('desk-review-note').hidden = !enabled;
      el('booking-note').hidden = el('review-note').hidden = enabled;
      reserve.querySelector('span').textContent = enabled ? '연습용 예약 내용 확인' : '예약하기';
      reserve.setAttribute('aria-describedby',enabled ? 'desk-note' : 'booking-note');
      review.setAttribute('aria-describedby',enabled ? 'desk-review-note' : 'review-note');
      el('basket-open').disabled = reviewAdd.disabled = enabled;
      add.hidden = reviewAdd.hidden = enabled || !basket;
      for (const id of models) {
        const {tick,field,minus,plus,stock} = controls[id];
        stock.hidden = !enabled;
        stock.id = 'remaining-'+id;
        if (!enabled) stock.textContent = '';
        for (const input of [tick,field,minus,plus])
          input.setAttribute('aria-describedby','limits-'+id+(enabled ? ' '+stock.id : ''));
      }
      setDay(validDay(day) ? day : '');
      render();
    }
    function restore() {
      shared = false;
      const next = deskSnapshot(api.isDate);
      if (next || desk) switchPreview(next);
      if (next) return;
      const hash = location.hash.slice(1) || new URLSearchParams(location.search).get('model');
      const fleet = /^fleet~(\d{4}-\d{2}-\d{2})~(\d{1,2})~(\d{1,2})~(\d{1,2})$/.exec(hash);
      const old = /^selection~(\d{4}-\d{2}-\d{2})(?:~([1-4])~(fami|open|coco))?$/.exec(hash);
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
    el('booking-boarding').addEventListener('input',render);
    function selection() {
      render();
      if (!active || !boarding.validate()) return null;
      return {...active,ferryTime:boarding.value()};
    }
    reserve.hidden = typeof review.showModal !== 'function';
    reserve.onclick = () => {
      if (!selection()) return;
      receipt(active,'review-','review-');
      el('review-limit').hidden = !active.saving;
      el('review-cars').textContent = active.vehicles.map(v => v.name+' '+v.count+'대').join(' · ');
      reserve.focus({preventScroll:true});
      review.showModal();
      review.scrollTop = 0;
    };
    review.querySelector('.sheet-close').onclick = closeReview;
    el('review-terms').onclick = event => {
      closeReview();
      if (desk) {
        event.preventDefault();
        el('driver-check').focus();
      }
    };
    review.addEventListener('click',event => {
      if (event.target !== review) return;
      const rect = review.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) closeReview();
    });
    window.udoPage?.dispose(closeReview);
    if (basket) {
      add.hidden = reviewAdd.hidden = false;
      add.onclick = () => {
        if (desk) return;
        const plan = selection();
        if (plan) basket.add(plan);
      };
      reviewAdd.onclick = () => {
        if (desk) return;
        const plan = selection();
        if (!review.open || !plan) return;
        closeReview();
        basket.add(plan);
      };
    }
    fill({fami:1});
    setDay(day);
    restore();
    render();
    page.hidden = false;
    el('booking-fallback').hidden = true;
    window.addEventListener('hashchange',restore,events);
    setupLimits(events);
    window.islandTool?.({
      name:'compare_udo_rentals',
      description:'Estimate day rental at Coconara in KRW. Supply a date in Korea and at least one vehicle. Fami and Open seat two, Coco seats one. No availability check, reservation or payment.',
      inputSchema:{type:'object',additionalProperties:false,required:['day','quantities'],properties:{
        day:{type:'string',description:'Rental day, YYYY-MM-DD in Korea'},
        quantities:{type:'object',additionalProperties:false,minProperties:1,
          properties:Object.fromEntries(models.map(id => [id,{type:'integer',minimum:0,maximum:maxUnits}]))}
      }},
      async execute(input) {
        if (desk) throw Error('Exit the training preview to compare other rental plans.');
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
