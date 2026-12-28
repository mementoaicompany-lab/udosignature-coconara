/* Local, date-specific plans. Never store a price, a customer identifier or a booking. */
(() => {
  'use strict';
  const storageKey = 'coconara:plans:v1';
  const events = {signal: window.udoPage?.signal};
  window.udoPage?.dispose(()=>{delete window.cocoReservation;});
  const el = id => document.getElementById(id);
  const key = p => [p.day,p.guests,p.model].join('/');
  const oneDay = 86400000;
  const dayAt = (start,n) => new Date(Date.parse(start)+n*oneDay).toISOString().slice(0,10);
  const dayName = day => '일월화수목금토'[new Date(day).getUTCDay()];
  function label(day){
    const [y,m,d]=day.split('-').map(Number);
    return y+'년 '+m+'월 '+d+'일 ('+dayName(day)+')';
  }
  function node(tag, value, className){
    const entry=document.createElement(tag);
    if (value!=null) entry.textContent=value;
    if (className) entry.className=className;
    return entry;
  }
  function action(name,handler){
    const button=node('button',name);
    button.type='button';
    button.addEventListener('click',handler);
    return button;
  }
  function setClose(dialog){
    const close=()=>dialog.close();
    dialog.querySelector('.sheet-close').addEventListener('click',close);
    dialog.addEventListener('click',event=>{
      if(event.target!==dialog) return;
      const rect=dialog.getBoundingClientRect();
      if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)close();
    });
  }
  function calendar({kstDate,closed,validDay},date){
    const strip=el('day-strip'), week=el('week'), grid=el('month-grid'), sheet=el('rental-month');
    const prev=el('month-prev'), next=el('month-next'), open=el('month-open');
    let first='', shown='', month='';
    setClose(sheet);
    function choose(day){
      if(!validDay(day)||closed(day)) {sync(); return;}
      if(sheet.open) sheet.close();
      date.value=day;
      date.dispatchEvent(new Event('change',{bubbles:true}));
    }
    function buttonFor(day,short){
      const today=kstDate(), unavailable=closed(day);
      const button=action(null,()=>choose(day));
      button.dataset.day=day;
      button.disabled=day<today||unavailable;
      button.setAttribute('aria-label',label(day)+(unavailable?' 휴무':day===today?' 오늘':''));
      button.setAttribute('aria-pressed',String(!button.disabled&&day===date.value));
      if(day===today)button.setAttribute('aria-current','date');
      if(short)button.append(node('span',day===today?'오늘':day===dayAt(today,1)?'내일':dayName(day)));
      const value=Number(day.slice(8));
      button.append(node('b',value===1&&short?Number(day.slice(5,7))+'/1':value));
      if(unavailable)button.append(node('small','휴무'));
      if(dayName(day)==='일')button.className='sunday';
      if(dayName(day)==='토')button.className='saturday';
      return button;
    }
    function drawMonth(day,focus=false){
      month=day.slice(0,7)+'-01';
      const year=Number(month.slice(0,4)), index=Number(month.slice(5,7));
      el('month-label').textContent=year+'년 '+index+'월';
      prev.disabled=month.slice(0,7)<=kstDate().slice(0,7);
      next.disabled=month==='9999-12-01';
      const days=new Date(Date.UTC(year,index,0)).getUTCDate();
      const nodes=Array.from({length:days},(_,i)=>buttonFor(dayAt(month,i),false));
      nodes[0].style.gridColumnStart=String(new Date(month).getUTCDay()+1);
      grid.replaceChildren(...nodes);
      if(focus){
        const button=nodes.find(b=>b.dataset.day===day&&!b.disabled)||nodes.find(b=>!b.disabled)||next;
        button.focus();
      }
    }
    prev.onclick=()=>drawMonth(dayAt(month,-1));
    next.onclick=()=>drawMonth(dayAt(month,31));
    el('month-reset').onclick=()=>drawMonth(kstDate(),true);
    open.onclick=()=>{
      sheet.showModal();
      drawMonth(validDay(date.value)?date.value:kstDate(),true);
    };
    grid.addEventListener('keydown',event=>{
      const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[event.key];
      if(!delta||!event.target.dataset.day)return;
      event.preventDefault();
      let day=dayAt(event.target.dataset.day,delta);
      while(closed(day))day=dayAt(day,Math.sign(delta));
      if(validDay(day))drawMonth(day,true);
    });
    function sync(){
      const today=kstDate();
      const picked=validDay(date.value)?date.value:today;
      const stamp=today+'/'+date.value;
      if(stamp===shown)return;
      shown=stamp;
      if(!first||first<today||picked<first||picked>dayAt(first,6)){
        const start=dayAt(picked,-3);
        first=dayAt(picked,3).startsWith('+')?'9999-12-25':start>today?start:today;
      }
      const retainFocus=week.contains(document.activeElement);
      const nodes=Array.from({length:7},(_,i)=>buttonFor(dayAt(first,i),true));
      week.replaceChildren(...nodes);
      if(retainFocus)nodes.find(b=>b.dataset.day===picked)?.focus({preventScroll:true});
      el('strip-date').textContent=validDay(date.value)?label(date.value):'이용일을 골라 주세요';
      if(sheet.open)drawMonth(month<today?today:month);
    }
    // Keep the date input as the fallback for browsers without a dialog.
    // Expose only one calendar once the 7-day strip is ready.
    strip.hidden=false;
    date.closest('.pick-date').hidden=true;
    date.closest('.picker-inputs').classList.add('party-only');
    open.setAttribute('aria-describedby','strip-date day-error');
    return sync;
  }

  window.cocoReservation=api=>{
    const {config,money,quote,kstDate,closed,validDay}=api;
    const basket=el('rental-basket'), badge=el('basket-count'), list=el('basket-lines');
    const open=el('basket-open'), add=el('basket-add'), note=el('basket-notice');
    const more=el('basket-more'), storage=el('basket-storage');
    if(typeof basket?.showModal!=='function')return;
    const date=el('ride-day');
    const syncCalendar=date?calendar(api,date):()=>{};
    const ids=Object.keys(config.vehicles);
    let rows=[], local=true, editing=null, lastDay=kstDate();
    function unavailable(){
      local=false;
      storage.textContent='브라우저에 저장할 수 없어 이 페이지를 떠나면 담은 일정이 사라져요.';
    }
    // Treat local data as untrusted. Only restore exact dates, party counts and known models.
    function restore(){
      if(!local)return;
      let raw;
      try {raw=window.localStorage.getItem(storageKey);}
      catch {unavailable();return;}
      rows=[];
      if(!raw)return;
      let parsed;
      try{parsed=JSON.parse(raw);}catch{return;}
      if(!Array.isArray(parsed))return;
      const found=new Set();
      for(const row of parsed){
        if(!row||typeof row.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(row.day)
          ||!Number.isFinite(Date.parse(row.day))||dayAt(row.day,0)!==row.day
          ||!Number.isInteger(row.guests)||row.guests<1||row.guests>4||!ids.includes(row.model))continue;
        const entry={day:row.day,guests:row.guests,model:row.guests===1?'coco':row.model};
        if(found.has(key(entry)))continue;
        found.add(key(entry));
        rows.push(entry);
      }
    }
    function commit(){
      if(local){
        try{window.localStorage.setItem(storageKey,JSON.stringify(rows));}
        catch{unavailable();}
      }
      editing=null;
      render();
    }
    function duplicate(row){
      return rows.some(r=>key(r)===key(row)&&key(r)!==editing);
    }
    const cars = q=>q.vehicles.map(v=>v.name+' '+v.count+'대').join(' + ');
    function controls(parent,entry){
      const day=node('input');
      day.type='date';day.min=kstDate();day.value=entry.day;
      const guests=node('select'), model=node('select');
      for(let n=1;n<=4;n++)guests.add(new Option(n+'명',n));
      for(const id of ids)model.add(new Option(config.vehicles[id].name,id));
      guests.value=String(entry.guests);model.value=entry.model;
      const fields=node('div',null,'basket-fields');
      for(const [title,field] of [['이용일',day],['탑승 인원',guests],['차종',model]]){
        const label=node('label',title);label.append(field);fields.append(label);
      }
      const detail=node('p');detail.setAttribute('role','status');
      const selection=()=>({day:day.value,guests:Number(guests.value),model:model.value});
      const update=()=>{
        const solo=guests.value==='1';
        if(solo)model.value='coco';
        model.disabled=solo;
        const changed=selection();
        save.disabled=true;
        if(!validDay(changed.day))detail.textContent='오늘 또는 이후 날짜를 골라 주세요.';
        else if(closed(changed.day))detail.textContent='휴무일이에요. 다른 날을 골라 주세요.';
        else if(duplicate(changed))detail.textContent='같은 일정이 이미 있어요.';
        else{
          const q=quote(changed);
          detail.textContent=cars(q)+' · 운전자 '+q.drivers+'명 · '+money(q.limitedIfAvailable??q.regular)
            +(q.limitedIfAvailable!==null?' (할인 시)':'');
          save.disabled=false;
        }
      };
      const save=action('변경 저장',()=>{
        const old=editing;
        restore();
        const i=rows.findIndex(r=>key(r)===old);
        if(i<0){editing=null;render();note.textContent='다른 창에서 변경된 장바구니를 불러왔어요.';return;}
        update();if(save.disabled)return;
        rows[i]=selection();
        commit();note.textContent='일정이 변경됐어요.';
        list.querySelectorAll('.basket-edit')[i].focus();
      });
      const buttons=node('div',null,'basket-buttons');
      buttons.append(action('취소',()=>{
        editing=null;render();
        list.querySelectorAll('.basket-edit')[rows.findIndex(r=>key(r)===key(entry))]?.focus();
      }),save);
      fields.addEventListener('input',update);
      fields.addEventListener('change',update);
      parent.append(fields,detail,buttons);
      update();
    }
    function item(entry,i,q){
      const li=node('li');
      if(key(entry)===editing){
        controls(li,entry);return li;
      }
      const top=node('div',null,'basket-row');
      const image=node('img');
      image.alt='';image.src='/assets/'+config.art[entry.model][0]+'.webp';
      const text=node('div');
      text.append(node('strong',label(entry.day)));
      if(q){
        text.append(node('p',cars(q)),node('span',q.guests+'명 · 운전자 '+q.drivers+'명 필요'));
      }else{
        text.append(node('p',config.vehicles[entry.model].name+' · '+entry.guests+'명'),
          node('em',closed(entry.day)?'휴무일':'이용일 지남'));
      }
      top.append(image,text);
      const buttons=node('div',null,'basket-buttons');
      const amend=action('일정 변경',()=>{
        editing=key(entry);note.textContent='';render();
        list.querySelector('input').focus();
      });
      const description=label(entry.day)+' '+(q?cars(q):config.vehicles[entry.model].name)+' '+entry.guests+'명';
      amend.className='basket-edit';
      amend.setAttribute('aria-label',description+' 일정 변경');
      const remove=action('삭제',()=>{
        restore();
        rows=rows.filter(r=>key(r)!==key(entry));commit();
        note.textContent='일정을 삭제했어요.';
        (list.querySelectorAll('.basket-edit')[Math.min(i,rows.length-1)]||more).focus();
      });
      remove.setAttribute('aria-label',description+' 삭제');
      if(q)buttons.append(node('b',money(q.limitedIfAvailable??q.regular)+(q.limitedIfAvailable===null?'':'~')));
      buttons.append(amend,remove);
      li.append(top,buttons);
      return li;
    }
    function render(){
      badge.textContent=String(rows.length);
      if(!basket.open)return;
      let base=0, sale=0, pending=false;
      const items=rows.map((row,i)=>{
        const q=validDay(row.day)&&!closed(row.day)?quote(row):null;
        if(q){
          base+=q.regular;sale+=q.limitedIfAvailable??q.regular;
        }else pending=true;
        return item(row,i,q);
      });
      list.replaceChildren(...items);
      el('basket-blank').hidden=!!rows.length;
      el('basket-invalid').hidden=!pending;
      el('basket-cost').hidden=!base;
      el('basket-base').textContent=money(base);
      el('basket-sale').textContent=money(sale);
      el('basket-discount').hidden=base===sale;
      el('basket-action').textContent=rows.length?'일정 추가':'일정 선택';
    }
    function show(message=''){
      editing=null;
      basket.showModal();note.textContent=message;
      render();basket.scrollTop=0;
    }
    function load(){
      restore();editing=null;note.textContent='';render();
    }
    setClose(basket);
    open.hidden=false;
    open.onclick=()=>{load();show();};
    more.onclick=event=>{
      basket.close();
      if(date){
        event.preventDefault();
        api.reveal();
        el('month-open').focus({preventScroll:true});
      }
    };
    window.addEventListener('storage',e=>{
      if(!local)return;
      if(e.key!==storageKey&&e.key!==null)return;
      load();
      if(basket.open)note.textContent='다른 창에서 변경한 일정을 반영했어요.';
    },events);
    window.addEventListener('pageshow',load,events);
    function rollDay(){
      if(lastDay===kstDate())return;
      lastDay=kstDate();load();syncCalendar();
    }
    const timer=window.setInterval(rollDay,30000);
    window.udoPage?.dispose(()=>clearInterval(timer));
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)rollDay();},events);
    load();
    if(!add)return;
    const previewAdd=el('preview-add');
    function addCurrent(){
      const q=api.current();
      if(!q)return;
      if(el('rental-preview').open)el('rental-preview').close();
      editing=null;
      restore();
      const row={day:q.day,guests:q.guests,model:q.vehicles[0].id};
      if(duplicate(row)){show('이미 같은 일정이 담겨 있어요.');return;}
      rows.unshift(row);commit();
      show('선택한 일정을 담았어요.');
    }
    add.hidden=previewAdd.hidden=false;
    add.onclick=previewAdd.onclick=addCurrent;
    return valid=>{
      add.disabled=previewAdd.disabled=!valid;
      syncCalendar();
    };
  };
})();
