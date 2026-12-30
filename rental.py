"""Build customer-facing prices, dated terms and vehicle illustrations from one price list."""
from html import escape
from datetime import date
from json import dumps

ART={'coco':('pink-coco-journey',1536,1024),'fami':('fami-pink',1536,1024),'open':('open-pink',1362,1155)}
LINKS={'coco':'/udo-scooter/','fami':'/udo-electric-car/#fami','open':'/udo-electric-car/#open'}
TITLE={'coco':'코코','fami':'파미','open':'오픈카'}
PROSE={
 'coco':'혼자서 가볍게, 친구와 한 대씩. 자전거로 균형 잡는 데 익숙한 분께 추천해요.',
 'fami':'운전자는 앞에, 동승자는 뒤에 앉아요. 지붕과 가림막이 바람을 줄여줘요. 비나 강풍이 있는 날에는 운행 여부를 먼저 물어보세요.',
 'open':'두 분이 나란히 앉을 수 있어요. 옆이 트여 있고, 스쿠터를 운전해 본 분께 추천해요.'
}
LINES={
 'license':'M3 5h18v14H3z M7 10a1.7 1.7 0 1 0 3.4 0A1.7 1.7 0 1 0 7 10 M6 15q3-4 6 0 M15 10h3m-3 4h3',
 'passenger':'M6 8a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M2 19a7 6 0 0 1 14 0M16 5a3 3 0 0 1 0 6 M18 14q4 1 4 5',
 'clock':'M3 12a9 9 0 1 0 18 0A9 9 0 1 0 3 12 M12 7v5l3 2'
}
def icon(name):
    return f'<svg width="29" height="29" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="{LINES[name]}"/></svg>'
def money(value):
    return f'{value:,}원'
def art(key, stage=False):
    name,w,h=ART[key]
    alt={'coco':'1인승 코코 전기스쿠터','fami':'앞뒤 좌석이 있는 파미','open':'두 좌석이 나란한 오픈카'}[key]
    load='fetchpriority="high"' if stage else 'loading="lazy"'
    return f'<img src="/assets/{name}.webp" width="{w}" height="{h}" alt="{alt} 일러스트" {load}>'
def sales(prices,route):
    start,end=[date.fromisoformat(prices[k]).strftime('%Y.%m.%d') for k in ('discountStart','discountEnd')]
    if route=='udo-electric-car/':
        return f'''<aside class="terms"><strong>파미와 오픈카 모두 선착순 한정 수량</strong>
        <p>선택한 날짜에 할인 옵션이 남아 있을 때만 할인이 적용됩니다. 일반권과 차량 및 이용 시간이 같아요. 예약은 매장에서 신청을 확인한 뒤 확정돼요.</p>
        <small>1대 기준 · {prices['checkedAt']} {prices['source']}</small></aside>'''
    return f'''<aside class="terms" data-through="{prices['discountEnd']}">
    <strong>코코 할인 이용일 {start} – {end}</strong>
    <p>{escape(prices['discountTerms'])} 예약은 매장에서 신청을 확인한 뒤 확정돼요.</p>
    <small>1대 기준 · {prices["checkedAt"]} {prices["source"]}</small></aside>'''
def rate(v):
    return f'''<div class="rate"><span>1대 정상가 <b>{money(v["regular"])}</b></span>
      <span class="limited">1대 한정 할인가 <b>{money(v["discount"])}</b></span></div>'''
def boardwalk(source,prices):
    frames,picks,details=[],[],[]
    for key,lettering,layout in (
        ('fami','Fami','앞뒤로 앉는 2인승'),
        ('open','Open','나란히 앉는 2인승'),
        ('coco','Coco','1인승 전기스쿠터')
    ):
        vehicle=prices['vehicles'][key]
        name=vehicle['name']
        first=key=='fami'
        frames.append(f'''<div class="board-car" data-car="{key}"{" data-driving" if first else ""}>
          <span class="board-letter" lang="en">{lettering}</span>
          <span class="ride-frame">{art(key,stage=first)}</span>
        </div>''')
        picks.append(f'<button type="button" data-pick="{key}" aria-pressed="{str(first).lower()}">{name}</button>')
        period='<small>선택한 날짜에 할인 수량이 남아 있을 때 적용돼요.</small>'
        if key=='coco':
            period=f'<small data-offer>할인 이용일 {prices["discountStart"].replace("-",".")}~{prices["discountEnd"].replace("-",".")}</small>'
        details.append(f'''<div data-spec="{key}"{'' if first else ' hidden'}>
          <h2><a href="{LINKS[key]}" data-event="vehicle_detail_click" data-vehicle="{key}">{name} [[icon:arrow-up-right]]</a></h2>
          <p>{layout}</p>
          <div class="board-rate">종일 1대 <span><span class="sr-only">정상가 </span>{money(vehicle["regular"])}</span>
            <strong{' data-offer' if key=='coco' else ''}><small>선착순 한정</small> {money(vehicle["discount"])}</strong>
          </div>{period}
        </div>''')
    return (source.replace('{{BOARD_ART}}',''.join(frames))
                  .replace('{{BOARD_PICKS}}',''.join(picks))
                  .replace('{{BOARD_DETAILS}}',''.join(details)))

def comparison(prices):
    def spread(key, seats, scene, tip):
        v=prices['vehicles'][key]
        name=v['name']
        path='/assets/coast-'+key
        return f'''<article class="coast-model" id="{key}">
          <a class="enlarge" href="{path}-1600.webp" aria-label="{name} 주행 이미지 크게 보기">
            <img src="{path}-512.webp" srcset="{path}-512.webp 512w, {path}-960.webp 960w, {path}-1600.webp 1600w" sizes="(max-width:600px) 45vw, (max-width:1300px) 31vw, 396px" width="1600" height="900" alt="{scene}" decoding="async" loading="lazy">
            <video poster="/assets/comparison-{key}.webp" data-src="/assets/comparison-{key}.mp4" muted playsinline loop preload="none" aria-hidden="true" disablepictureinpicture></video>
            <span>[[icon:plus]]</span>
          </a>
          <h2><a href="{LINKS[key]}" data-event="vehicle_detail_click" data-vehicle="{key}">{name} [[icon:arrow-up-right]]</a></h2>
          <p>{seats}</p><p class="vehicle-hint">{tip}</p>
          <div class="coast-price"><span><span class="sr-only">정상가 </span>{money(v['regular'])}</span>
            <b class="limited"><small>한정</small><span class="sr-only"> 할인가 </span>{money(v['discount'])}</b></div>
        </article>'''
    return '<div class="coast-spread" id="comparison-clips">'+''.join([
        spread('coco','1인승 · 스쿠터','해안길을 각자 한 대씩 달리는 코코 전기스쿠터','자전거에 익숙하다면 한 사람에 한 대씩'),
        spread('fami','2인승 · 앞뒤로','지붕이 있는 분홍색 파미에 앞뒤로 앉은 두 사람','지붕과 앞유리가 햇볕과 바람을 막아줘요'),
        spread('open','2인승 · 나란히','바다가 보이는 길에서 나란히 앉아 달리는 오픈카','옆이 트여 두 사람이 함께 바다를 봐요')])+'''</div>
        <dialog id="coast-gallery" aria-labelledby="coast-name">
          <div class="coast-view"><img width="1600" height="900" alt="선택한 차량의 해안도로 주행 장면">
            <button type="button" aria-label="사진 닫기" autofocus>[[icon:x]]</button>
          </div>
          <div class="coast-controls">
            <button type="button" aria-label="이전 사진">[[icon:arrow-left]]</button>
            <strong id="coast-name" aria-live="polite"></strong>
            <button type="button" aria-label="다음 사진">[[icon:arrow-right]]</button>
          </div>
        </dialog>'''

def models(prices, detail):
    if not detail:
        return comparison(prices)

    def model(key):
        v=prices['vehicles'][key]
        photo,w,h,alt={
            'fami':('fami-white-front-side',1000,799,'출입문을 연 흰색과 노란색 파미의 앞쪽과 옆쪽'),
            'open':('open-pink-front-side',1000,750,'두 자리가 나란히 놓인 분홍색 오픈카')
        }[key]
        return f'''<article id="{key}">
          <figure data-reveal="photo"><img src="/assets/{photo}.webp" width="{w}" height="{h}" alt="{alt}" loading="lazy"></figure>
          <div class="model-title"><h2>{v["name"]}</h2><span>{v["style"]}</span></div>
          <p>{PROSE[key]}</p>{rate(v)}<p class="limit">{v["limit"]}</p>
          <a class="detail-link" href="/reservation/?model={key}">{v["name"]} 요금 계산</a> <a class="detail-link" href="/training/#lesson-{key}">{v["name"]} 교육영상</a></article>'''
    return '<div class="line-up">'+''.join(model(k) for k in ['fami','open'])+'</div><p class="fine illustration">코코나라 차량 사진입니다. 배정되는 차량의 색상은 달라질 수 있어요.</p>'

def components(source, route, cfg, read):
    p=cfg['pricing']
    if not route:source=boardwalk(source,p)
    v=p['vehicles']
    if route=='reservation/':
        limits=''.join(f'<li>{escape(info["name"])} · {escape(info["limit"])}</li>' for info in v.values())
        source=source.replace('{{LIMIT_SUMMARY}}',f'<ul>{limits}</ul>')
    data={**p,'closures':cfg['closures'],'conditions':cfg['rules'],'quoteUrl':cfg['baseUrl']+route}
    data['art']={k:list(ART[k]) for k in ART}
    source+='<script type="application/json" id="rental-data">'+dumps(data,ensure_ascii=False).replace('<','\\u003c')+'</script>'
    for name in LINES:
        source=source.replace('{{'+name.upper()+'}}',icon(name))
    for key,t in [('RATE',rate(v['coco'])),('MODELS',models(p,bool(route))),('SALE',sales(p,route)),
                  ('END',p['discountEnd']),('PERIOD',p['discountStart'].replace('-','.')+'~'+p['discountEnd'].replace('-','.')),
                  ('TWO_COCO',money(2*v['coco']['regular'])),('TWO_COCO_SALE',money(2*v['coco']['discount'])),
                  ('TRIO',money(v['fami']['regular']+v['coco']['regular'])),
                  ('FOUR',money(2*v['fami']['regular'])),('FOUR_SALE',money(2*v['fami']['discount'])),
                  ('TRIO_SALE',money(v['fami']['discount']+v['coco']['discount'])),
                  ('REGULAR_OPEN',money(v['open']['regular'])),('REGULAR_COCO',money(v['coco']['regular'])),('REGULAR_FAMI',money(v['fami']['regular']))]:
        source=source.replace('{{'+key+'}}',t)
    return source
