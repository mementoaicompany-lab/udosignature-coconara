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
  function calendar({kstDate,closed,dayMode,validDay,label},choose,lockedDay) {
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
      const last = dateAt(today,365);
      next.disabled = !!lock || shown.slice(0,7) >= last.slice(0,7);
      const days = new Date(Date.UTC(year,month,0)).getUTCDate();
      const nodes = [];
      for (let n=1;n<=days;n++) {
        const value = dateAt(shown,n-1);
        const b = button(n,value);
        b.disabled = value < today || value > last || closed(value) || (!!lock && value !== lock);
        b.className = ['sunday','','','','','','saturday'][new Date(value).getUTCDay()];
        b.setAttribute('aria-pressed',String(!b.disabled && value === selected));
        const mode = dayMode(value);
        const tag = mode === 'ferry' ? '결항' : mode ? '휴무' : value === today ? '오늘' : '';
        if (mode) b.dataset.dayMode = mode;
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
      if (validDay(day) && day <= dateAt(kstDate(),365)) draw(day,day);
    });
    prev.onclick = () => draw(dateAt(shown,-1));
    next.onclick = () => draw(dateAt(shown,31));
    el('booking-reset').onclick = () => draw(kstDate());
    return (day,redraw=false) => {
      selected = day;
      if (redraw && shown && lock === lockedDay() && drawnOn === kstDate()) {
        // A background status update should not jump to a different month.
        draw(shown,grid.contains(document.activeElement) ? document.activeElement.dataset.day : null);
        return;
      }
      if (!shown || !day || lock !== lockedDay() || drawnOn !== kstDate() || !day.startsWith(shown.slice(0,7))) {
        draw(lockedDay() || (day && day <= dateAt(kstDate(),365) ? day : kstDate()));
        return;
      }
      for (const b of grid.children) {
        b.disabled = !validDay(b.dataset.day) || b.dataset.day > dateAt(kstDate(),365) || (!!lock && b.dataset.day !== lock);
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

  // The quote and basket are local. Never issue desk requests in a training preview.
  function setupRequests(api,basket,controls,isPreview,onModesChanged) {
    const endpoint = 'https://ops.udosignature.com/desk/';
    const form = el('booking-request'), fields = form.querySelector('fieldset');
    const review = el('booking-review'), close = review.querySelector('.sheet-close');
    const send = el('request-send'), error = el('request-error');
    const payment = el('request-payment');
    const {payConsent,refundConsent} = form.elements;
    function setPaymentTerms(paying) {
      payment.hidden = !paying;
      for (const field of [refundConsent,payConsent]) {
        field.disabled = !paying;
        field.required = paying;
        if (!paying) field.checked = false;
      }
      if (!paying) return;
      const sameDay = plan.day === api.kstDate();
      const cutoff = el('refund-deadline');
      const message = sameDay ? '오늘 이용하는 예약은 지금부터 당일 취소 기준이 적용돼요.' :
        api.label(dateAt(plan.day,-1)) + ' 밤 11시 59분까지 취소 시 전액 환불 (한국 시간)';
      if (cutoff.textContent !== message) {
        cutoff.textContent = message;
        refundConsent.checked = payConsent.checked = false;
      }
    }
    const fleetNotice = el('booking-availability'), reviewNotice = el('review-availability');
    const notices = [fleetNotice,reviewNotice];
    const receipt = el('request-receipt');
    const pauseNotice = el('booking-paused'), note = el('booking-note');
    const normalNote = note.textContent, pauseText = pauseNotice.querySelector('p').textContent;
    // The store-wide hold is independent of the selected day's inventory. Keep
    // the notice in place across date changes until a successful lookup clears it.
    let paused = false;
    let plan, selectedDay, lookup, snapshot, state, sending = false, submitted = false, departing = false;
    // Preserve the same idempotency token across an uncertain response, even
    // if the sheet is reopened. Never retain a name, phone or request here.
    const tokens = new Map(), accepted = new Set();
    const tripKey = trip => trip.link+'|'+trip.ferryTime;
    const eligible = day => api.validDay(day) && day <= dateAt(api.kstDate(),365);
    const options = {credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'};
    let modeLookup, calendarActive = false;
    const corrections = new Map();
    const isMode = mode => mode === 'ferry' || mode === 'closed';
    function blockDay(day,mode) {
      // A day-specific response takes precedence over an older calendar request.
      if (modeLookup) corrections.set(day,mode);
      api.modes.set(day,mode);
      if (!sending) onModesChanged();
    }
    async function refreshModes() {
      if (!window.fetch || !window.AbortController || isPreview() || sending || modeLookup) return;
      corrections.clear();
      const controller = modeLookup = new AbortController();
      const timeout = setTimeout(()=>controller.abort(),8000);
      try {
        const response = await fetch(endpoint+'day-modes',{...options,signal:controller.signal});
        if (!response.ok) return;
        const {days} = await response.json();
        if (isPreview() || sending || controller.signal.aborted || !days || typeof days !== 'object' || Array.isArray(days)) return;
        for (const [day,mode] of corrections) days[day] = mode;
        const entries = Object.entries(days);
        if (entries.some(([day,mode]) => !api.isDate(day) || !isMode(mode))) return;
        if (entries.length === api.modes.size && entries.every(([day,mode])=>api.modes.get(day)===mode)) return;
        api.modes.clear();
        for (const [day,mode] of entries) api.modes.set(day,mode);
        onModesChanged();
      } catch {
        // Retain known closures if offline. The desk also validates each selected date.
      } finally {
        clearTimeout(timeout);
        if (modeLookup === controller) modeLookup = null;
      }
    }
    const modeTimer = window.setInterval(()=>{ if (!document.hidden) refreshModes(); },60000);
    const profileButton = el('request-fill'), profileStatus = el('request-profile-status');
    const copied = new Set();
    let profileRequest, member = false, choice;
    function resetProfile() {
      profileRequest?.abort();
      profileRequest = null;
      profileButton.disabled = false;
      profileStatus.textContent = '';
      for (const input of copied) input.value = '';
      copied.clear();
    }
    function syncAccount() {
      if (sending) return;
      const signedIn = document.documentElement.hasAttribute('data-member');
      const guest = choice === 'guest' || (!choice && document.documentElement.hasAttribute('data-guest'));
      const next = signedIn && !guest;
      if (member !== next) {
        resetProfile();
        form.elements.consent.checked = false;
        refundConsent.checked = payConsent.checked = false;
        error.hidden = true;
      }
      member = next;
      el('request-method').hidden = !signedIn;
      el('request-guest').setAttribute('aria-pressed',String(!member));
      el('request-member').setAttribute('aria-pressed',String(member));
      el('request-profile').hidden = !member;
      el('request-guest-note').hidden = member;
    }
    window.addEventListener('udo:account',syncAccount,api.events);
    el('request-guest').onclick = () => { choice = 'guest'; syncAccount(); };
    el('request-member').onclick = () => { choice = 'member'; syncAccount(); };
    syncAccount();
    profileButton.onclick = async () => {
      if (!member || profileRequest || !review.open || fields.disabled || !available()) return;
      const inputs = [form.elements.name,form.elements.phone];
      if (inputs.every(input=>input.value.trim())) {
        profileStatus.textContent = '이미 입력한 내용은 그대로 두었어요. 불러올 항목을 비우고 다시 눌러 주세요.';
        return;
      }
      const controller = profileRequest = new AbortController();
      const timeout = setTimeout(()=>controller.abort(),8000);
      profileButton.disabled = true;
      profileStatus.textContent = '회원 정보를 불러오고 있어요.';
      try {
        const response = await fetch('https://account.udosignature.com/api/booking-profile',{
          ...options,method:'POST',credentials:'include',signal:controller.signal,
          headers:{'Content-Type':'application/json'},body:JSON.stringify({consent:true})
        });
        if (profileRequest !== controller) return;
        if (response.status === 401) {
          profileStatus.textContent = '로그인이 만료됐어요. 비회원 예약을 선택하거나 다시 로그인해 주세요.';
          return;
        }
        if (!response.ok) throw Error();
        const {profile} = await response.json();
        if (profileRequest !== controller || controller.signal.aborted || !review.open ||
            !form.isConnected || fields.disabled || !member || !available()) return;
        if (!profile) {
          profileStatus.textContent = '저장된 예약 정보가 없어요. 이름과 전화번호를 직접 입력해 주세요.';
          return;
        }
        if (!inputs.every(input=>typeof profile[input.name] === 'string')) throw Error();
        for (const input of inputs) {
          // Keep any edits made before or during the lookup.
          if (input.value.trim()) continue;
          input.value = profile[input.name];
          input.removeAttribute('aria-invalid');
          input.removeAttribute('aria-describedby');
          copied.add(input);
        }
        error.hidden = true;
        profileStatus.textContent = '빈칸에 회원 정보를 채웠어요. 신청 전에 확인해 주세요.';
      } catch {
        if (profileRequest === controller)
          profileStatus.textContent = '불러오지 못했어요. 직접 입력하거나 다시 시도해 주세요.';
      } finally {
        clearTimeout(timeout);
        if (profileRequest === controller) {
          profileRequest = null;
          profileButton.disabled = false;
        }
      }
    };
    function soldOut() {
      return plan?.vehicles.filter(v => snapshot?.available[v.id] === false) || [];
    }
    function available() {
      return !!plan && !paused && !isPreview() && eligible(plan.day) && !accepted.has(tripKey(plan)) && snapshot?.day === plan.day &&
        snapshot.enabled && !soldOut().length && !!window.crypto?.randomUUID;
    }
    function display() {
      const blocked = !available(), preview = isPreview();
      const onHold = paused && !preview;
      const paying = !blocked && snapshot.payment === 'toss';
      pauseNotice.hidden = !onHold;
      pauseNotice.querySelector('button').disabled = state === 'loading' || !eligible(selectedDay);
      note.textContent = onHold ? '예약 신청이 일시 중단되어 장바구니에 담아도 예약되지 않아요.' :
        blocked ? normalNote : paying ? '대여료 전액을 결제하면 예약이 확정돼요.' : '예약은 매장 확인 후 확정돼요. 온라인 결제는 없어요.';
      if (!submitted) el('review-title').textContent = onHold ? '요금 미리보기' : '예약 내용 확인';
      let text = '';
      if (!preview && api.validDay(selectedDay)) {
        if (plan && accepted.has(tripKey(plan))) text = '이 일정은 이미 신청했어요. 변경이 필요하면 매장에 문의해 주세요.';
        else if (!eligible(selectedDay)) text = '예약 신청은 오늘부터 365일 뒤까지 가능해요.';
        else if (state === 'loading') text = '예약 접수 여부를 확인하고 있어요.';
        else if (state === 'failed') text = '접수 여부를 확인할 수 없어요. 요금 확인과 장바구니는 이용할 수 있어요.';
        else if (onHold) text = pauseText;
        else if (!snapshot?.enabled) text = '이 날짜는 온라인 접수가 닫혀 있어요. 요금 확인과 장바구니는 이용할 수 있어요.';
        else if (!window.crypto?.randomUUID) text = '예약 신청은 최신 브라우저에서 이용해 주세요.';
        else if (soldOut().length) text = soldOut().map(v=>v.name).join('·')+' 매진 · 다른 차종이나 날짜를 선택해 주세요.';
        else if (!plan) text = '접수 가능한 날짜예요.';
      }
      for (const notice of notices) {
        notice.hidden = !text || (notice === fleetNotice && onHold && state === 'ready');
        notice.toggleAttribute('data-blocked',state!=='loading');
        notice.querySelector('p').textContent = text;
        notice.querySelector('button').hidden = (plan && accepted.has(tripKey(plan))) || state==='loading' || !eligible(selectedDay) || !blocked;
      }
      for (const id of api.models) {
        const {stock} = controls[id];
        if (preview) continue;
        const sold = !paused && snapshot?.enabled && !snapshot.available[id];
        stock.hidden = !sold;
        stock.toggleAttribute('data-sold',!!sold);
        stock.textContent = sold ? '매진' : '';
        stock.id = 'remaining-'+id;
        const {tick,field,minus,plus} = controls[id];
        for (const input of [tick,field,minus,plus])
          input.setAttribute('aria-describedby','limits-'+id+(sold ? ' '+stock.id : ''));
      }
      el('booking-reserve').querySelector('span').textContent = preview ? '연습용 예약 내용 확인' :
        blocked ? '요금 미리보기' : '예약 내용 확인';
      el('review-note').hidden = blocked || paying;
      el('review-payment').hidden = !paying;
      el('review-amount-label').textContent = paying ? '오늘 결제할 금액' : plan?.saving ? '할인 시 예상 대여료' : '예상 대여료';
      el('review-limit').hidden = paying || !plan?.saving;
      review.setAttribute('aria-describedby', preview ? 'desk-review-note' :
        submitted ? 'request-receipt' : blocked ? 'review-availability' : paying ? 'review-payment' : 'review-note');
      form.hidden = blocked || submitted;
      if (form.hidden) resetProfile();
      setPaymentTerms(paying);
      send.disabled = fields.disabled = form.hidden || sending || !review.open;
      el('review-add').hidden = preview || !basket;
      send.textContent = paying ? (sending ? '결제 준비 중…' : api.money(plan.estimated)+' 결제하기') :
        sending ? '신청 중…' : '예약 신청';
      close.disabled = sending;
      el('review-add').disabled = preview || sending;
    }
    async function refresh() {
      lookup?.abort();
      lookup = snapshot = null;
      if (isPreview() || !eligible(selectedDay)) { state = ''; display(); return; }
      if (!window.fetch || !window.AbortController) { state = 'failed'; display(); return; }
      const day = selectedDay;
      const request = new AbortController();
      lookup = request;
      const timeout = setTimeout(()=>request.abort(),8000);
      state = 'loading';
      display();
      try {
        const response = await fetch(endpoint+'availability?day='+day, {...options,signal:request.signal});
        if (!response.ok) throw Error();
        const data = await response.json();
        if (request !== lookup) return;
        if (request.signal.aborted) throw Error();
        if (data?.day === day && isMode(data.dayMode)) {
          if (typeof data.paused === 'boolean') paused = data.paused;
          blockDay(day,data.dayMode);
          return;
        }
        if (data?.day !== day || typeof data.enabled !== 'boolean' ||
            ('paused' in data && typeof data.paused !== 'boolean') ||
            ('payment' in data && data.payment !== 'toss') ||
            !api.models.every(id => typeof data.available?.[id] === 'boolean')) throw Error();
        paused = data.paused === true;
        snapshot = data;
        state = 'ready';
      } catch {
        if (request === lookup) state = 'failed';
      } finally {
        clearTimeout(timeout);
        if (request === lookup) display();
      }
    }
    for (const notice of [pauseNotice,...notices]) notice.querySelector('button').onclick = refresh;
    document.addEventListener('visibilitychange',()=>{
      if (!document.hidden) refreshModes();
      if (!document.hidden && paused && !sending && !isPreview() && selectedDay && state !== 'loading') refresh();
    },api.events);
    function clear() {
      resetProfile();
      form.reset();
      for (const item of fields.elements) {
        item.removeAttribute('aria-invalid');
        item.removeAttribute('aria-describedby');
      }
      error.hidden = true;
      error.textContent = '';
      submitted = false;
      receipt.hidden = true;
      el('request-ref').textContent = '';
      el('review-title').textContent = '예약 내용 확인';
      el('review-plan').hidden = false;
    }
    function warn(text,field) {
      error.textContent = text;
      error.hidden = false;
      if (field) {
        field.setCustomValidity(text);
        field.reportValidity();
        field.setCustomValidity('');
        field.setAttribute('aria-invalid','true');
        field.setAttribute('aria-describedby','request-error');
      }
      (field || error).focus();
    }
    function received(result,trip) {
      clear();
      submitted = true;
      el('review-title').textContent = '신청 내역';
      el('review-plan').hidden = true;
      el('request-ref').textContent = result.ref;
      el('request-day').textContent = api.label(trip.day);
      el('request-time').textContent = api.boardingLabel(trip.ferryTime);
      el('request-cars').textContent = trip.vehicles.map(v=>v.name+' '+v.count+'대').join(' · ');
      el('request-amount').textContent = api.money(result.amount);
      receipt.hidden = false;
      review.scrollTop = 0;
      receipt.querySelector('.request-success').focus();
      basket?.accepted(trip);
      refresh();
    }
    form.oninput = event => {
      // A delayed session check must not attach an in-progress guest request.
      if (!member) choice = 'guest';
      copied.delete(event.target);
      event.target.removeAttribute('aria-invalid');
      event.target.removeAttribute('aria-describedby');
      error.hidden = true;
    };
    // Do not submit on implicit Enter, link navigation, or an SDK action.
    form.onsubmit = event => event.preventDefault();
    send.onclick = async () => {
      if (profileRequest) return warn('회원 정보를 불러온 뒤 신청해 주세요.');
      if (sending || submitted || !review.open || form.hidden || !available() ||
          !api.validBoarding(plan.ferryTime) || !form.isConnected) return;
      const f = form.elements;
      const name = f.name.value.trim(), phone = f.phone.value.trim().replace(/[\s-]/g,'');
      const request = f.request.value.trim();
      if (name.length < 2 || name.length > 40) return warn('신청자명을 2~40자로 입력해 주세요.',f.name);
      if (!/^0\d{8,10}$/.test(phone)) return warn('0으로 시작하는 전화번호 전체를 입력해 주세요. 숫자 9~11자리예요.',f.phone);
      if (request.length > 300) return warn('요청사항은 300자 이내로 입력해 주세요.',f.request);
      if (!f.driving.checked) return warn('운전자 면허와 탑승 조건을 확인해 주세요.',f.driving);
      if (!f.consent.checked) return warn('개인정보 수집·이용에 동의해야 신청할 수 있어요.',f.consent);
      const trip = plan;
      const paying = snapshot.payment === 'toss';
      if (paying) {
        if (window.self !== window.top) return warn('코코나라 홈페이지에서 직접 결제해 주세요.');
        // Recheck the KST cutoff if the customer kept this sheet open overnight.
        setPaymentTerms(true);
        if (!refundConsent.checked) return warn('당일 취소와 환불 기준을 먼저 확인해 주세요.',refundConsent);
        if (!payConsent.checked) return warn('대여료 전액 결제에 동의해 주세요.',payConsent);
        if (!Number.isSafeInteger(trip.estimated) || trip.estimated <= 0 ||
            el('review-amount').textContent !== api.money(trip.estimated))
          return warn('결제 금액을 확인할 수 없어요. 창을 닫고 요금을 다시 확인해 주세요.');
      }
      const key = tripKey(trip);
      if (!tokens.has(key)) tokens.set(key,window.crypto.randomUUID());
      const payload = {
        token:tokens.get(key), day:trip.day, ferryTime:trip.ferryTime, name, phone, request, consent:true,
        quantities:Object.fromEntries(api.models.map(id=>[id,trip.quantities[id] || 0]))
      };
      if (paying) {
        payload.payment = 'toss';
        payload.refundPolicy = refundConsent.value;
        payload.amount = trip.estimated;
      }
      sending = true;
      error.hidden = true;
      display();
      const controller = new AbortController();
      const timeout = setTimeout(()=>controller.abort(),15000);
      try {
        // A one-time grant binds this request to the active account. Customer
        // form fields never go to the account service, cookies never go to the desk.
        const headers = {'Content-Type':'application/json'};
        if (member) {
          const auth = await fetch('https://account.udosignature.com/api/checkout',{
            ...options,credentials:'include',signal:controller.signal,method:'POST',headers,
            body:JSON.stringify({request:payload.token})
          });
          const account = auth.ok && await auth.json();
          if (account.authenticated !== true || !/^[a-f0-9]{64}$/.test(account.grant))
            return warn('로그인 상태를 확인할 수 없어요. 비회원 예약을 선택하거나 다시 로그인해 주세요.');
          headers.Authorization = 'Bearer '+account.grant;
        }
        if (!review.isConnected || !review.open || isPreview() || controller.signal.aborted) return;
        const response = await fetch(endpoint+'booking',{
          ...options,signal:controller.signal,method:'POST',headers,
          body:JSON.stringify(payload)
        });
        const result = await response.json();
        if (!review.isConnected || !review.open || isPreview() || controller.signal.aborted) return;
        if (response.status >= 400 && response.status < 500 && response.status!==408) {
          tokens.delete(key);
          if (response.status === 409 && typeof result?.error === 'string' && /결항|휴무/.test(result.error)) {
            blockDay(trip.day,result.error.includes('결항') ? 'ferry' : 'closed');
            return;
          }
          if (response.status === 409 && result?.paused === true) {
            paused = true;
            snapshot = null;
            clear();
            display();
            review.scrollTop = 0;
            reviewNotice.querySelector('button').focus();
            return;
          }
          warn(typeof result?.error === 'string' ? result.error : '신청 내용을 다시 확인해 주세요.');
          if (response.status === 409) refresh();
          return;
        }
        if (paying) {
          if (![200,201].includes(response.status) || result?.status !== 'payment' ||
              typeof result.checkoutUrl !== 'string' ||
              !/^https:\/\/pay\.udosignature\.com\/#checkout=[a-f0-9]{64}$/.test(result.checkoutUrl)) throw Error();
          if (result.amount !== trip.estimated)
            return warn('확인한 금액과 결제 금액이 달라 진행을 멈췄어요. 요금을 다시 확인해 주세요.');
          // This handoff is not a confirmation. Never persist the checkout token
          // or remove the cart entry before the customer has actually paid.
          location.assign(result.checkoutUrl);
          departing = true;
          return;
        }
        if (![200,201].includes(response.status) || result?.status !== 'requested' || result.day !== trip.day ||
            !/^CO-\d{8}-[A-Z0-9]{6}$/.test(result.ref) || !Number.isSafeInteger(result.amount) || result.amount<0)
          throw Error();
        tokens.delete(key);
        accepted.add(key);
        received(result,trip);
      } catch {
        if (review.isConnected && review.open && !isPreview())
          warn(paying ? '결제 화면을 열지 못했어요. 잠시 후 같은 내용으로 다시 시도해 주세요.' :
            '접수 결과를 확인하지 못했어요. 같은 내용으로 ‘예약 신청’을 다시 눌러 주세요. 계속되면 매장에 접수 여부를 문의해 주세요.');
      } finally {
        clearTimeout(timeout);
        if (!departing) {
          sending = false;
          if (review.isConnected) {
            if (api.closed(trip.day)) onModesChanged();
            syncAccount();
            display();
          }
        }
      }
    };
    review.addEventListener('cancel',event=>{if(sending) event.preventDefault();});
    review.addEventListener('close',()=>{if (!review.open) {clear(); display();}});
    el('request-done').onclick = () => review.close();
    window.addEventListener('pagehide', clear, api.events);
    window.addEventListener('pageshow',event=>{
      if (event.persisted && !departing) refreshModes();
      if (!event.persisted || !departing) return;
      departing = sending = false;
      review.close();
      syncAccount();
      refreshModes();
      refresh();
    },api.events);
    window.udoPage?.dispose(()=>{
      clearInterval(modeTimer);
      modeLookup?.abort();
      lookup?.abort();
      lookup = null;
      clear();
    });
    return {
      update(day,selection,previewOnly) {
        plan = selection;
        if (isPreview()) {
          modeLookup?.abort();
          modeLookup = null;
          calendarActive = false;
        } else if (!calendarActive && !previewOnly) {
          calendarActive = true;
          refreshModes();
        }
        if (isPreview() || previewOnly || api.closed(day)) {
          lookup?.abort();
          lookup = snapshot = null;
          selectedDay = '';
          display();
        } else if (selectedDay !== day) {
          selectedDay = day;
          refresh();
        } else display();
      },
      open(){clear();display();if(!isPreview() && state!=='loading')refresh();},
      busy(){return sending;}
    };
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
    const isPreview = () => !!desk || location.hash.startsWith('#desk-preview');
    const closeReview = () => { if (review.open && !requests.busy()) review.close(); };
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
    const requests = setupRequests(api,basket,controls,isPreview,()=>{
      setDay(day,true);
      basket?.refreshModes();
      render();
    });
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
      el(section+'amount-label').textContent = q.saving ? '할인 시 예상 대여료' : '예상 대여료';
      el(prices+'regular').textContent = money(q.regular);
      el(prices+'saving').textContent = '−'+money(q.saving);
      el(prices+'amount').textContent = money(q.estimated);
    }
    function render(previewOnly=false) {
      if (requests.busy()) return;
      const counts = {};
      const unavailable = desk && !validDay(desk.day);
      let invalid = false;
      for (const id of models) {
        const {tick,field,minus,plus,normal,actual,stock} = controls[id];
        const remaining = desk?.remaining[id];
        const cap = unavailable || remaining===0 ? 0 : maxUnits;
        if (desk) {
          stock.textContent = unavailable ? (api.closed(day) ? '휴무' : '지난 날짜')
            : !remaining ? '매진' : '선택 가능';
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
      const changed = review.open && q?.link !== active?.link && el('request-receipt').hidden;
      if (changed) closeReview();
      active = q;
      requests.update(day,q && {...q,ferryTime:boarding.value()},previewOnly===true);
      const special = !controls.coco.tick.disabled && !controls.coco.normal.hidden && validDay(day);
      offer.hidden = !special;
      coco.classList.toggle('special',special);
      if (special) controls.coco.tick.setAttribute('aria-label',
        '코코 종일권 선택, 기간 한정 특가 1대 '+controls.coco.actual.textContent+', '+through.textContent);
      reserve.disabled = !q;
      add.disabled = !!desk || !q;
      el('booking-estimate').hidden = !q;
      const mode = api.dayMode(day);
      const notice = el('booking-day-notice');
      notice.hidden = !mode || !!desk;
      notice.textContent = notice.hidden ? '' : label(day)+' · '+(mode === 'ferry' ? '우도행 배 결항' : '매장 휴무')+'으로 예약할 수 없어요. 다른 날을 선택해 주세요.';
      const error = el('booking-error');
      error.hidden = !!q;
      if (!q) {
        error.textContent = !notice.hidden ? notice.textContent : unavailable ? '휴무일이거나 지난 날짜여서 차량을 선택할 수 없어요.'
          : desk && !Object.values(desk.remaining).some(Boolean) ? '선택한 날짜의 모든 차종이 매진됐어요.'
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
      if (desk) api.modes.clear();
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
      setDay(day >= kstDate() ? day : '');
      render();
    }
    function restore() {
      if (requests.busy()) return;
      shared = false;
      const next = deskSnapshot(api.isDate);
      if (next || desk) switchPreview(next);
      if (next) return;
      if (isPreview()) { closeReview(); render(); return; }
      const hash = location.hash.slice(1) || new URLSearchParams(location.search).get('model');
      const fleet = /^(?:fleet|cart)~(\d{4}-\d{2}-\d{2})~(\d{1,2})~(\d{1,2})~(\d{1,2})$/.exec(hash);
      const old = /^selection~(\d{4}-\d{2}-\d{2})(?:~([1-4])~(fami|open|coco))?$/.exec(hash);
      if (models.includes(hash)) fill({[hash]:1});
      else if (fleet || old) {
        const when = (fleet || old)[1];
        if (!api.isDate(when)) return;
        const counts = fleet ? api.quantities(Object.fromEntries(models.map((id,i)=>[id,Number(fleet[i+2])])))
          : old[2] ? api.legacy(Number(old[2]),old[3]) : {fami:1};
        if (!counts) return;
        if (hash.startsWith('cart~')) {
          const plan = {day:when,quantities:counts};
          choosePlan(basket?.find(plan) || plan);
          return;
        }
        day = when; shared = true;
        fill(counts);
      } else return;
      setDay(day >= kstDate() ? day : '');
      render();
    }
    function choosePlan(plan) {
      if (isPreview() || requests.busy()) return;
      shared = false;
      const guest = document.documentElement.hasAttribute('data-guest') || new URLSearchParams(location.search).get('guest') === '1';
      history.replaceState(history.state,'',location.pathname + (guest ? '?guest=1' : ''));
      day = plan.day;
      fill(plan.quantities);
      boarding.field.querySelector('select').value = plan.ferryTime || '';
      setDay(day >= kstDate() ? day : '');
      render();
      if (active && api.validBoarding(plan.ferryTime)) reserve.click();
      else if (active) boarding.validate();
      else el('booking-error').focus();
    }
    basket?.onChoose(choosePlan);
    el('booking-boarding').addEventListener('input',()=>render());
    function selection() {
      render();
      if (!active || !boarding.validate()) return null;
      return {...active,ferryTime:boarding.value()};
    }
    reserve.hidden = typeof review.showModal !== 'function';
    reserve.onclick = () => {
      if (review.open || requests.busy() || !selection()) return;
      receipt(active,'review-','review-');
      el('review-cars').textContent = active.vehicles.map(v => v.name+' '+v.count+'대').join(' · ');
      reserve.focus({preventScroll:true});
      review.showModal();
      requests.open();
      review.scrollTop = 0;
    };
    review.querySelector('.sheet-close').onclick = closeReview;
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
        if (isPreview() || requests.busy()) return;
        const plan = selection();
        if (plan) basket.add(plan);
      };
      reviewAdd.onclick = () => {
        if (isPreview() || requests.busy()) return;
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
        if (isPreview() || requests.busy() || review.open) throw Error('Exit the training preview to compare other rental plans.');
        if (!input || Object.keys(input).some(key => !['day','quantities'].includes(key)) || !quote(input))
          throw Error('Choose a valid open date and at least one vehicle.');
        day = input.day; fill(input.quantities); setDay(day); render(true);
        page.scrollIntoView({block:'start'});
        return active;
      }
    });
    return {refresh(){ setDay(day >= kstDate() ? day : ''); render(); }};
  };
  window.udoPage?.dispose(() => { delete window.cocoBooking; });
})();
