/* One date, pricing and quantity model for the planner and every page's basket. */
(() => {
  'use strict';
  const config = JSON.parse(document.getElementById('rental-data').textContent);
  const models = ['fami', 'open', 'coco']; // Stable order in shared links.
  const maxUnits = 99; // Two-digit estimate input, not an inventory count.
  const kstDate = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0,10);
  const money = amount => amount.toLocaleString('ko-KR') + '원';
  const closed = day => config.closures.some(item => item.date === day);
  const isDate = day => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)
    && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10) === day;
  const validDay = day => isDate(day) && day >= kstDate() && !closed(day);
  function label(day) {
    const [y,m,d] = day.split('-').map(Number);
    return y + '년 ' + m + '월 ' + d + '일 (' + '일월화수목금토'[new Date(day).getUTCDay()] + ')';
  }

  // The estimate helps the shop plan arrivals. It never changes the daily
  // vehicle count, price or shared quote URL. Legacy carts have no time.
  const validBoarding = time => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  const boardingLabel = time => validBoarding(time) ? time+'쯤' : '아직 미정';
  function boardingField(parent, prefix, initial) {
    const field = document.getElementById('boarding-template').content.firstElementChild.cloneNode(true);
    const input = field.querySelector('input'), undecided = field.querySelector('button');
    const error = field.querySelector('.boarding-error');
    input.id = prefix+'-ferry-time';
    field.querySelector('label').htmlFor = input.id;
    error.id = prefix+'-boarding-error';
    const help = prefix+'-boarding-help';
    undecided.setAttribute('aria-label','하우목동항행 배 탑승 예상 시각 아직 미정');
    parent.prepend(field);
    function chooseUnknown(unknown) {
      input.required = !unknown;
      undecided.setAttribute('aria-pressed',String(unknown));
      if (unknown) input.value = '';
      input.removeAttribute('aria-invalid');
      input.setAttribute('aria-describedby',help);
      error.hidden = true;
    }
    const focus = () => {
      field.scrollIntoView({block:'center'});
      input.focus({preventScroll:true});
    };
    // null = awaiting a choice, '' = explicitly undecided.
    const value = () => !input.required ? '' : validBoarding(input.value) ? input.value : null;
    function validate() {
      if (value() !== null) return true;
      error.hidden = false;
      input.setAttribute('aria-invalid','true');
      input.setAttribute('aria-describedby',error.id+' '+help);
      focus();
      return false;
    }
    if (validBoarding(initial)) input.value = initial;
    chooseUnknown(initial === '');
    input.addEventListener('input',() => chooseUnknown(false));
    undecided.onclick = () => {
      chooseUnknown(input.required);
      field.dispatchEvent(new Event('input',{bubbles:true}));
    };
    return {field,value,validate,focus};
  }

  // Normalize quantities from storage, share links and the local estimate tool.
  function quantities(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).some(key => !models.includes(key))) return null;
    const units = {};
    for (const id of models) {
      const n = Object.hasOwn(input,id) ? input[id] : 0;
      if (!Number.isInteger(n) || n < 0 || n > maxUnits) return null;
      if (n) units[id] = n;
    }
    return Object.keys(units).length ? units : null;
  }

  // Older links and carts chose seating for 1–4 guests. Convert once to counts.
  function legacy(guests, model) {
    if (!Number.isInteger(guests) || guests < 1 || guests > 4 || !models.includes(model)) return null;
    if (model === 'coco') return {coco:guests};
    return quantities({[model]:Math.floor(guests/2), coco:guests%2});
  }

  function unit(id,day) {
    const v = config.vehicles[id];
    return id === 'coco' && (day < config.discountStart || day > config.discountEnd)
      ? v.regular : v.discount;
  }
  function quote({day, quantities:input}) {
    const counts = quantities(input);
    if (!counts || !validDay(day)) return null;
    const vehicles = Object.entries(counts).map(([id,count]) => {
      const {name,regular,limit,style} = config.vehicles[id];
      return {id,name,count,limit,style,regular,price:unit(id,day)};
    });
    const sum = field => vehicles.reduce((total,v) => total + v.count*v[field],0);
    const regular = sum('regular'), estimated = sum('price');
    const link = new URL('/reservation/',config.quoteUrl).href + '#fleet~' + day +
      '~' + models.map(id => counts[id] || 0).join('~');
    return {
      day, quantities:counts, vehicles,
      drivers:vehicles.reduce((n,v) => n + v.count,0),
      regular, estimated, saving:regular-estimated, currency:'KRW',
      limitedIfAvailable:estimated < regular ? estimated : null,
      discountModels:vehicles.filter(v => v.price < v.regular).map(v => v.name),
      cocoDiscountPeriod:[config.discountStart,config.discountEnd],
      terms:config.discountTerms, conditions:config.conditions,
      pricingDate:config.checkedAt, bookingEnabled:false,
      nextStep:'예약 준비 중입니다. 수량에 따른 예상 요금이며 실제 예약이나 결제는 진행되지 않습니다.',
      link
    };
  }

  // Keep published season labels accurate for tabs left open across midnight.
  const events = {signal:window.udoPage?.signal};
  const api = {config,models,maxUnits,kstDate,money,closed,isDate,validDay,label,
    quantities,legacy,unit,quote,events,validBoarding,boardingLabel,boardingField};
  function checkSale() {
    if (kstDate() <= config.discountEnd) return;
    document.querySelectorAll('[data-offer], .coast-spread #coco .limited, .solo .limited')
      .forEach(el => { el.hidden = true; });
    const sale = document.querySelector('[data-through]');
    if (sale) {
      sale.querySelector('strong').textContent = '코코의 시즌 할인 기간이 끝났습니다.';
      sale.querySelector('p').textContent = '코코는 정상가로 이용할 수 있어요.';
    }
  }
  checkSale();
  const basket = window.cocoReservation?.(api);
  const booking = window.cocoBooking?.(api,basket);
  let lastDay = kstDate();
  function rollDay() {
    if (lastDay === kstDate()) return;
    lastDay = kstDate();
    checkSale();
    basket?.refresh();
    booking?.refresh();
  }
  window.addEventListener('pageshow',rollDay,events);
  document.addEventListener('visibilitychange',() => { if (!document.hidden) rollDay(); },events);
  const timer = window.setInterval(rollDay,30000);
  window.udoPage?.dispose(() => clearInterval(timer));
})();
