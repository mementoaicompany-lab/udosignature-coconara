// A guest can look up one booking and explicitly request its cancellation.
// Keep the reference and phone in this form only. A request does not itself issue a refund.
(() => {
  'use strict';
  const el = id => document.getElementById('guest-'+id);
  const form = el('lookup');
  if (!form || !window.fetch || !window.AbortController) return;
  const refInput = el('ref'), phoneInput = el('phone'), find = el('find');
  const status = el('status'), result = el('result'), note = el('note');
  const reason = el('reason');
  const cancel = el('cancel'), confirm = el('confirm'), send = el('send');
  const states = {requested:'예약신청', confirmed:'예약확정', completed:'이용완료', cancelled:'취소완료'};
  const payments = {pending:'결제 진행 중', waiting:'입금 대기', review:'결제 확인 중', paid:'결제완료', refunded:'환불완료', unpaid:'미결제'};
  const events = {signal:window.udoPage?.signal};
  let active, booking, timer;
  function clearResult() {
    active?.abort();
    active = booking = null;
    clearTimeout(timer);
    result.hidden = reason.hidden = cancel.hidden = confirm.hidden = true;
    find.disabled = send.disabled = false;
    status.textContent = note.textContent = reason.textContent = el('summary').textContent = '';
  }
  function reset() {
    clearResult();
    refInput.value = phoneInput.value = '';
  }
  function canRequest() {
    return booking && ['requested','confirmed'].includes(booking.status) &&
      !['pending','refunded'].includes(booking.payment) && !booking.cancelRequestedAt && !booking.cancelReason;
  }
  function beforeCutoff() {
    if (!canRequest()) return false;
    const remaining = Date.parse(booking.day+'T00:00:00+09:00') - Date.now();
    clearTimeout(timer);
    if (remaining > 0) {
      // The browser limits the length of a timer. Recheck long bookings daily.
      timer = setTimeout(beforeCutoff,Math.min(remaining,86400000));
      return true;
    }
    cancel.hidden = confirm.hidden = true;
    phoneInput.value = '';
    note.textContent = '온라인 취소 요청 기한이 지났어요. 당일 결항 등은 카카오톡으로 매장에 알려 주세요.';
    return false;
  }
  function display(row,requested) {
    booking = row;
    result.hidden = false;
    el('summary').textContent = '이용일 '+row.day+' · '+states[row.status]+' · '+payments[row.payment];
    status.textContent = '예약을 찾았어요.';
    if (row.cancelReason) {
      reason.textContent = '취소 사유 · '+row.cancelReason;
      reason.hidden = false;
    }
    if (row.status === 'cancelled' || row.payment === 'refunded') {
      note.textContent = row.payment === 'refunded' ? '환불이 완료됐어요.' : '취소된 예약이에요.';
    } else if (row.cancelReason) {
      status.textContent = '취소 처리 중이에요.';
      note.textContent = '처리가 끝나면 여기에서 취소와 환불 여부를 확인할 수 있어요.';
    } else if (requested || row.cancelRequestedAt) {
      status.textContent = '취소 요청을 접수했어요.';
      note.textContent = '매장 확인 후 취소와 환불 처리가 진행돼요. 예약을 다시 조회하면 처리 상태를 확인할 수 있어요.';
    } else if (!canRequest()) {
      note.textContent = '온라인 취소 요청이 어려운 예약이에요. 도움이 필요하시면 매장에 문의해 주세요.';
    } else if (beforeCutoff()) {
      note.textContent = '취소 요청 후 매장에서 처리 상태를 확인해 드려요.';
      cancel.hidden = false;
    }
    if (cancel.hidden) phoneInput.value = '';
  }
  async function submit(action) {
    if (active) return;
    const request = action === 'request';
    const ref = refInput.value.trim().toUpperCase();
    const phone = phoneInput.value.replace(/[\s-]/g,'');
    if (request && (confirm.hidden || !beforeCutoff() || booking.ref !== ref)) return;
    clearResult();
    if (!/^CO-\d{8}-[A-Z0-9]{6}$/.test(ref)) {
      status.textContent = 'CO로 시작하는 예약번호 전체를 입력해 주세요.';
      refInput.focus();
      return;
    }
    if (!/^0\d{8,10}$/.test(phone)) {
      status.textContent = '예약 시 입력한 전화번호 전체를 확인해 주세요.';
      phoneInput.focus();
      return;
    }
    const controller = active = new AbortController();
    const timeout = setTimeout(()=>controller.abort(),10000);
    find.disabled = send.disabled = true;
    status.textContent = request ? '취소 요청을 보내고 있어요.' : '예약을 찾고 있어요.';
    try {
      const response = await fetch('https://ops.udosignature.com/desk/guest-booking',{
        method:'POST', credentials:'omit', cache:'no-store', redirect:'error', referrerPolicy:'no-referrer',
        headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({ref,phone,action})
      });
      if (active !== controller) return;
      if (response.status === 409) {
        status.textContent = '온라인 취소 요청을 진행할 수 없어요. 처리 상태를 다시 조회하거나 매장에 문의해 주세요.';
        return;
      }
      if (response.status === 429) {
        status.textContent = '조회 요청이 많아요. 잠시 후 다시 시도해 주세요.';
        return;
      }
      if ([400,403,404].includes(response.status)) {
        status.textContent = '예약을 찾을 수 없어요. 예약번호와 전화번호를 확인해 주세요.';
        return;
      }
      if (!response.ok) throw Error();
      const data = await response.json();
      if (active !== controller) return;
      const row = data?.booking;
      if (data?.ok !== true || row?.ref !== ref || !/^\d{4}-\d{2}-\d{2}$/.test(row.day) ||
          new Date(row.day).toISOString().slice(0,10) !== row.day ||
          !Object.hasOwn(states,row.status) || !Object.hasOwn(payments,row.payment)) throw Error();
      display(row,request);
    } catch {
      if (active === controller) status.textContent = request ?
        '요청 결과를 확인하지 못했어요. 예약을 다시 조회하거나 매장에 문의해 주세요.' :
        '예약을 조회하지 못했어요. 잠시 후 다시 시도해 주세요.';
    } finally {
      clearTimeout(timeout);
      if (active === controller) {
        active = null;
        find.disabled = send.disabled = false;
        if (request) refInput.value = phoneInput.value = '';
      }
    }
  }
  form.oninput = clearResult;
  form.onreset = clearResult;
  form.onsubmit = event => { event.preventDefault(); submit('lookup'); };
  cancel.onclick = () => {
    if (cancel.hidden || !beforeCutoff()) return;
    cancel.hidden = true;
    confirm.hidden = false;
    el('back').focus();
  };
  el('back').onclick = () => {
    confirm.hidden = true;
    if (beforeCutoff()) { cancel.hidden = false; cancel.focus(); }
  };
  send.onclick = () => submit('request');
  document.addEventListener('visibilitychange',()=>{if (!document.hidden) beforeCutoff();},events);
  window.addEventListener('pagehide',reset,events);
  window.udoPage?.dispose(reset);
  reset();
  form.hidden = false;
})();
