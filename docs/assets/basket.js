/* Local plans only. Store the date, fleet and approximate ferry time only. */
(() => {
  'use strict';
  const storageKey = 'coconara:plans:v1';
  const el = id => document.getElementById(id);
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

  window.cocoReservation = api => {
    const {config,models,maxUnits,money,quote,kstDate,closed,isDate,label,quantities,legacy,events}=api;
    const basket=el('rental-basket'), badge=el('basket-count'), list=el('basket-lines');
    const open=el('basket-open'), note=el('basket-notice');
    const more=el('basket-more'), storage=el('basket-storage');
    if(typeof basket?.showModal!=='function')return;
    const key = row => [row.day,...models.map(id=>row.quantities[id]||0)].join('/');
    // A change of ferry is still the same day's rental.
    const planRow = (day,quantities,time) => api.validBoarding(time)
      ? {day,quantities,ferryTime:time} : {day,quantities};
    const cars = row => models.filter(id=>row.quantities[id]).map(id=>
      config.vehicles[id].name+' '+row.quantities[id]+'대').join(' + ');
    let rows=[], local=true, editing=null, choose;
    function find(plan){
      restore();
      return rows.find(row=>key(row)===key(plan));
    }
    function accepted(plan){
      const row=find(plan);
      if(!row||row.ferryTime!==plan.ferryTime)return;
      rows=rows.filter(item=>item!==row);
      commit();
    }
    function unavailable(){
      local=false;
      storage.textContent='브라우저에 저장할 수 없어 이 페이지를 떠나면 담은 일정이 사라져요.';
    }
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
        if(!isDate(row?.day))continue;
        const units=Object.hasOwn(row,'quantities')?quantities(row.quantities):legacy(row.guests,row.model);
        if(!units)continue;
        const entry=planRow(row.day,units,row.ferryTime);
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

    function controls(parent,entry){
      const day=node('input');
      day.type='date'; day.min=kstDate(); day.value=entry.day;
      const fields=node('div',null,'basket-fields');
      const fieldsById={};
      function field(title,input){
        const caption=node('label',title);
        caption.append(input);fields.append(caption);
      }
      field('이용일',day);
      for(const id of models){
        const input=node('input');
        input.type='number';input.inputMode='numeric';input.min='0';input.max=String(maxUnits);
        input.value=String(entry.quantities[id]||0);
        fieldsById[id]=input;
        field(config.vehicles[id].name+' (대)',input);
      }
      const arrival=node('div',null,'basket-boarding');
      const hint=node('p','차량을 미리 준비할 수 있도록 대략적인 시간을 골라 주세요. 당일 배 시간이나 도착 시간이 바뀌어도 따로 연락 주실 필요는 없어요. 영업시간 안에 편하게 오세요.');
      hint.id='basket-boarding-help';
      arrival.append(hint);
      const boarding=api.boardingField(arrival,'basket',entry.ferryTime);
      const detail=node('p');detail.setAttribute('role','status');
      function update(){
        const raw=Object.fromEntries(models.map(id=>[id,fieldsById[id].valueAsNumber]));
        const changed=planRow(day.value,quantities(raw),boarding.value());
        const q=quote(changed);
        save.disabled=true;
        if(!isDate(changed.day)||changed.day<kstDate())detail.textContent='오늘 또는 이후 날짜를 골라 주세요.';
        else if(closed(changed.day))detail.textContent=api.dayMode(changed.day)==='ferry'?'배가 결항돼요. 다른 날을 골라 주세요.':'휴무일이에요. 다른 날을 골라 주세요.';
        else if(!changed.quantities)detail.textContent='차종별로 0~'+maxUnits+'대까지, 한 대 이상 선택해 주세요.';
        else if(duplicate(changed))detail.textContent='같은 일정이 이미 있어요.';
        else {
          detail.textContent=cars(q)+' · 운전자 '+q.drivers+'명 · '+money(q.estimated)+(q.saving?' (할인 시)':'');
          save.disabled=false;
          return changed;
        }
      }
      const save=action('변경 저장',()=>{
        restore();
        const i=rows.findIndex(r=>key(r)===editing);
        if(i<0){editing=null;render();note.textContent='다른 창에서 변경된 장바구니를 불러왔어요.';return;}
        const revised=update();
        if(!revised||!boarding.validate())return;
        rows[i]=revised;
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
      parent.append(fields,arrival,detail,buttons);
      update();
    }
    function item(entry,i,q){
      const li=node('li');
      if(key(entry)===editing){
        controls(li,entry);return li;
      }
      const top=node('div',null,'basket-row');
      const image=node('img');
      const first=Object.keys(entry.quantities)[0];
      image.alt='';image.src='/assets/'+config.art[first][0]+'.webp';
      const text=node('div');
      text.append(node('strong',label(entry.day)),node('p',cars(entry)));
      if(q)text.append(node('span','운전자 '+q.drivers+'명 필요'));
      else text.append(node('em',api.dayMode(entry.day)==='ferry'?'결항':closed(entry.day)?'휴무일':'이용일 지남'));
      text.append(node('span','하우목동항행 탑승 예상 · '+api.boardingLabel(entry.ferryTime),'basket-ferry'));
      const art = node('span',null,'basket-picture');
      const frame = node('span',null,'ride-frame');
      frame.append(image);
      art.append(frame);
      top.append(art,text);
      const buttons=node('div',null,'basket-buttons');
      const amend=action('일정 변경',()=>{
        editing=key(entry);note.textContent='';render();
        list.querySelector('input').focus();
      });
      const description=label(entry.day)+' '+cars(entry);
      amend.className='basket-edit';
      amend.setAttribute('aria-label',description+' 일정 변경');
      const remove=action('삭제',()=>{
        restore();
        rows=rows.filter(r=>key(r)!==key(entry));commit();
        note.textContent='일정을 삭제했어요.';
        (list.querySelectorAll('.basket-edit')[Math.min(i,rows.length-1)]||more).focus();
      });
      remove.setAttribute('aria-label',description+' 삭제');
      if(q)buttons.append(node('b',money(q.estimated)+(q.saving?'~':'')));
      buttons.append(amend,remove);
      li.append(top,buttons);
      if(q){
        const link=node('a','요금·예약 가능 여부 확인','basket-continue');
        link.setAttribute('aria-label',description+' 요금·예약 가능 여부 확인');
        // Use the existing quote fields only. Ferry time stays out of the link.
        link.href=reservationPath()+new URL(q.link).hash.replace('#fleet~','#cart~');
        link.onclick=event=>{
          if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
          if(location.hash.startsWith('#desk-preview')){event.preventDefault();return;}
          if(!choose){basket.close();return;}
          event.preventDefault();
          const current=find(entry);
          if(!current){load();note.textContent='장바구니가 변경됐어요. 일정을 다시 골라 주세요.';return;}
          basket.close();
          choose(current);
        };
        li.append(link);
      }
      return li;
    }
    function reservationPath(){
      return document.documentElement.hasAttribute('data-guest') ? '/reservation/?guest=1' : '/reservation/';
    }
    function render(){
      badge.textContent=String(rows.length);
      if(!basket.open)return;
      more.href=reservationPath();
      let base=0, sale=0, pending=false;
      const items=rows.map((row,i)=>{
        const q=quote(row);
        if(q){
          base+=q.regular;sale+=q.estimated;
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
    function add(plan){
      const q=quote(plan);
      if(!q||!api.validBoarding(plan.ferryTime))return;
      const row=planRow(q.day,q.quantities,plan.ferryTime);
      editing=null;
      restore();
      if(duplicate(row)){show('이미 같은 일정이 담겨 있어요. 배 탑승 예상 시각은 ‘일정 변경’에서 바꿀 수 있어요.');return;}
      rows.unshift(row);commit();
      show('선택한 일정을 담았어요.');
    }
    basket.querySelector('.sheet-close').onclick=()=>basket.close();
    basket.addEventListener('click',event=>{
      if(event.target!==basket)return;
      const rect=basket.getBoundingClientRect();
      if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)basket.close();
    });
    open.hidden=false;
    open.onclick=()=>{load();show();};
    more.onclick=()=>basket.close();
    window.addEventListener('storage',e=>{
      if(!local)return;
      if(e.key!==storageKey&&e.key!==null)return;
      load();
      if(basket.open)note.textContent='다른 창에서 변경한 일정을 반영했어요.';
    },events);
    window.addEventListener('pageshow',load,events);
    window.udoPage?.dispose(()=>{if(basket.open)basket.close();});
    load();
    return {add,refresh:load,refreshModes(){if (!editing) render();},find,accepted,onChoose(fn){choose=fn;}};
  };
  window.udoPage?.dispose(()=>{delete window.cocoReservation;});
})();
