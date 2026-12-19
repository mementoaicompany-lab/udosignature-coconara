/* A quote is only a planning aid. No date, party or vehicle is sent to a server. */
(() => {
  'use strict';
  const kstDate = (ms = Date.now()) => new Date(ms + 9*3600000).toISOString().slice(0,10);
  const money = amount => amount.toLocaleString('ko-KR') + '원';
  const el = id => document.getElementById(id);
  const sale = document.querySelector('[data-through]');
  const offer = document.querySelector('[data-offer]');
  function checkSale() {
    if (offer && kstDate()>offer.dataset.offer) offer.hidden=true;
    if (!sale || kstDate() <= sale.dataset.through) return;
    document.querySelectorAll('#coco .limited, .solo .limited').forEach(x => { x.hidden = true; });
    sale.querySelector('strong').textContent = '코코의 시즌 할인 기간이 끝났습니다.';
    sale.querySelector('p').textContent = '현재 가격과 예약 가능 여부는 네이버 상품에서 확인해 주세요.';
  }
  checkSale();
  const input = el('question');
  if (input) {
    input.closest('.searchbox').hidden = false;
    const normalize = value => value.normalize('NFKC').toLowerCase().replace(/\s+/g, '')
      .replace(/([한두세네])(?:명|분|사람)/g,(_,n)=>String('한두세네'.indexOf(n)+1)+'인')
      .replace(/([1-4])(?:인승|인용|명|사람)/g,'$1인')
      .replace(/(?:오토바이|바이크)/g,'스쿠터').replace(/요금|비용/g,'가격');
    const search = () => {
      let count = 0;
      const query = input.value.replace(/([한두세네1-4])\s+(명|분|사람|인)/g,'$1$2').trim().split(/\s+/).map(normalize);
      for (const section of document.querySelectorAll('.faq-group')) {
        let matches = 0;
        section.querySelectorAll('details').forEach(row => {
          const answer = normalize(row.textContent);
          row.hidden = !query.every(word=>answer.includes(word));
          if (!row.hidden) { count++; matches++; }
        });
        section.hidden = !matches;
      }
      el('found').textContent = count ? '질문 '+ count + '개' : '해당하는 질문이 없어요. 다른 단어로 찾아보세요.';
    };
    input.addEventListener('input', search);
    search();
  }
  if (!el('rental-calculator')) return;
  const config = JSON.parse(el('rental-data').textContent);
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
      nextStep:'네이버 상품에서 날짜와 차량을 직접 선택하고 적용 가격과 수량을 확인하세요. 예약 전이며 실시간 재고 정보는 제공하지 않습니다.',
      product:document.querySelector('[data-placement="picker"]').href
    };
  }
  function paint(q) {
    el('day-error').hidden = true;
    el('estimate').hidden = false;
    el('cars').textContent = q.vehicles.map(v => v.name+' '+v.count+'대').join(' + ');
    el('drivers').textContent = '운전자 '+ q.drivers +'명 필요';
    const discounted = q.limitedIfAvailable !== null;
    el('amount-label').textContent = discounted ? q.discountModels.length < q.vehicles.length ? q.discountModels[0]+'만 할인 시' : '한정 할인 적용 시' : '정상가 합계';
    el('amount').textContent = money(discounted ? q.limitedIfAvailable : q.regular);
    el('regular').textContent = discounted
      ? '정상가 합계 ' + money(q.regular) + ' · 선착순 한정 수량'
      : '비수기 한정 할인 기간 외 · 예약 옵션 확인';
    const stage = el('scene-car');
    const ids = q.vehicles.map(v=>v.id).join('+');
    if (stage.dataset.ids === ids) return;
    stage.dataset.ids = ids;
    const images = q.vehicles.map(v=>{
      const [file,w,h] = config.art[v.id];
      const img = new Image(w,h);
      img.src='/assets/'+file+'.webp';
      img.alt=v.name+' '+v.style+' 일러스트';
      return img;
    });
    stage.replaceChildren(...images);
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
    if (invalidDay) {
      el('day-error').hidden = false;
      el('day-error').textContent = closed(date.value) ? '네이버 플레이스에 휴무로 표시된 날이에요. 다른 날짜를 골라 주세요.' : '이용일은 오늘부터 선택할 수 있어요.';
      el('estimate').hidden = true;
      return;
    }
    paint(quote({guests:party(),model:ride(),day:date.value}));
  }
  if (!date.value) {
    let day=Date.now()+86400000;
    while (closed(kstDate(day))) day+=86400000;
    date.value=kstDate(day);
  }
  calculator.hidden = false;
  calculator.addEventListener('input', event=>{
    if (event.target.name==='guests' && party()===1) calculator.dataset.lastModel=ride();
    if (event.target.name==='guests' && party()>1 && calculator.dataset.lastModel) {
      calculator.querySelector('[value="'+calculator.dataset.lastModel+'"]').checked=true;
      delete calculator.dataset.lastModel;
    }
    refresh();
  });
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) refresh(); });
  refresh();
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
      date.value=args.day;
      refresh();
      return result;
    }
  });
})();
