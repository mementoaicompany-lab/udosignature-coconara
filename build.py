"""Dependency-free static build. Edit src/, site.config.json and assets/, then python3 build.py."""
from pathlib import Path
from blog_feed import blog_feed
from island_family import account_links, family
from symbols import symbols
from kakao import with_kakao
from visitor_widget import widget
import json,html,shutil,hashlib,re
from rental import components, LINKS, art
from seo_support import enrich
from urllib.parse import urlparse
ROOT=Path(__file__).resolve().parent
C=json.loads((ROOT/'site.config.json').read_text())
BASE=C['baseUrl'].rstrip('/')+'/'
PATH=urlparse(BASE).path
D=ROOT/'docs'
D.mkdir(exist_ok=True)
# Rebuild only this project's generated assets; removed source images must not survive deployment.
if (D/'assets').exists():shutil.rmtree(D/'assets')
# Keep the original artwork in source, outside the public rental site.
unpublished=shutil.ignore_patterns('barcode_*.jpg','coupon-*.jpg','share-partners.jpg',
    'dalkom.webp','hundert.webp','desserts.webp','peanut-cup.webp')
shutil.copytree(ROOT/'assets',D/'assets',ignore=unpublished)
shutil.copyfile(ROOT/'favicon.ico',D/'favicon.ico')
def esc(s):return html.escape(str(s),quote=True)
def url(p=''):return PATH+p.lstrip('/')
def link(p):return url(p)
def asset_url(name):return url(name)+'?v='+hashlib.sha256((D/name).read_bytes()).hexdigest()[:12]
site_css=D/'assets/site.css'
site_css.write_text(re.sub(r'url\((fonts/[\w.-]+\.woff2)\)',lambda m:f'url({asset_url("assets/"+m[1])})',site_css.read_text()))
def read(name):
 return (ROOT/'src'/(name+'.html')).read_text()
def couple_photo(lazy=True):
 return f'<img src="{url("assets/couple-coast-1280.webp")}" srcset="{url("assets/couple-coast-640.webp")} 640w, {url("assets/couple-coast-1280.webp")} 1280w" sizes="(max-width:760px) calc(100vw - 36px), 640px" width="1280" height="853" alt="우도 바닷가에서 헬멧을 쓰고 각자 전기스쿠터를 타는 코코나라 캐릭터 일러스트" loading="{"lazy" if lazy else "eager"}" {"fetchpriority=high" if not lazy else ""}>'

def faq_content():
 groups=json.loads((ROOT/'content/faq.json').read_text())
 return ''.join('<section class="section wrap faq-group"><div class="faq"><h2>'+esc(label)+'</h2>'+''.join('<details id="faq-'+esc(slug)+'"><summary>'+esc(q)+'</summary><p>'+esc(a)+'</p></details>' for q,a,slug in items)+'</div></section>' for label,items in groups)

PAGES=json.loads((ROOT/'seo.pages.json').read_text())
# Owner-hosted training films. Leave the full videos unloaded until requested.
LESSONS = {
 'fami': ('2:42','96dc1c1be2','앞뒤로 앉는 파미의 운행 준비와 주차 방법을 확인하세요.'),
 'open': ('2:15','20d6c93814','나란히 앉는 오픈카의 손잡이와 주차 브레이크를 살펴보세요.'),
 'coco': ('1:44','92e5e68460','한 명씩 타는 코코의 시동과 균형 잡는 방법을 확인하세요.')
}
def lesson_rows():
 result=[]
 for key in LINKS:
  duration,version,note=LESSONS[key]
  name=C['pricing']['vehicles'][key]['name']
  vehicle='<span class="ride-frame">'+art(key,stage=True)+'</span>'
  scene=read('coastal-road').replace('{{CAST}}',vehicle)
  result.append(f"""<article id="lesson-{key}" class="lesson-tile">
    <a href="https://guide.udosignature.com/training/{key}.mp4?v={version}" class="movie" data-cinema="{name} 교육영상" aria-label="{name} 교육영상 재생, {duration}">
      <img hidden width="1280" height="720" src="/assets/lesson-{key}.webp" alt="{name} 교육영상 장면">
      {scene}
      <span class="play-mark"></span><span class="runtime">{duration}</span>
    </a>
    <h2>{name}</h2><p>{note}</p>
  </article>""")
 return ''.join(result)

def render(route,p):
 canonical=BASE+route
 if p.get('redirect'):
  target=BASE+p['redirect']
  return f'<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1, viewport-fit=cover"><title>{esc(p["title"])}</title><meta name="description" content="{esc(p["description"])}"><meta name="robots" content="noindex,follow"><link rel="canonical" href="{target}"><meta http-equiv="refresh" content="0;url={target}#driver-check"></head><body><h1>코코나라 이용 안내</h1><a href="{target}#driver-check">차량 이용 조건 보기</a><script>const hash=/^#(?:pickup|return-time)$/.test(location.hash)?"#driver-check":location.hash;const lessons=/^#(?:training$|lesson-)/.test(hash);location.replace((lessons?{json.dumps(BASE+"training/")}:{json.dumps(target)})+location.search+(hash||"#driver-check"))</script></body></html>'
 active=route
 if route in ('refund/','udo-ferry/'):active='reservation/'
 def navlink(r,label):
  current=' aria-current="page"' if r==active else ''
  note=badge=''
  if r in ('reservation/','training/'):
   if r=='reservation/':
    kind,prompt,short='book-ahead','매진 전에 미리 예약하세요!','매진 전!'
    icon='<path fill="#ffcc4b" stroke="currentColor" stroke-width="1.8" d="M10 3V2h3v1a6 6 0 0 1 4.5 5.8c0 5.2 2.5 5.5 2.5 7.2q0 1-1 1H4q-1 0-1-1c0-1.7 2.5-2 2.5-7.2A6 6 0 0 1 10 3Z"/><path fill="currentColor" d="M8.5 19h6a3 3 0 0 1-6 0Z"/>'
   else:
    kind,prompt,short='watch-ahead','미리 보면 더 빠른 출발!','빠른 출발'
    icon='<circle cx="11" cy="13" r="10" fill="currentColor"/><path fill="#fff" d="M9 8.4q-.7-.4-.7.5v8.2q0 .9.7.5l7-4.1q.6-.5 0-1Z"/>'
   note=f' class="{kind}" aria-label="{label}, {prompt}"'
   badge=(f'<span class="nav-badge" aria-hidden="true" data-short="{short}">'
          f'<svg viewBox="0 0 28 24" width="21" height="18" stroke-linejoin="round"><g>{icon}</g>'
          '<path fill="currentColor" d="M23.5 0Q24 4 28 4.5Q24 5 23.5 9Q23 5 19 4.5Q23 4 23.5 0Z"/></svg>'
          f'<span>{prompt}</span></span>')
  return f'<a href="{url(r)}" data-event="content_click" data-placement="category"{current}{note}>{label}{badge}</a>'
 nav=''.join(navlink(r,label) for r,label in [
  ('','홈'),('reservation/','예약'),('training/','교육영상'),
  ('location/','오시는길'),('reviews/','리뷰'),('faq/','FAQ')])
 b=C['business']
 details={**b,'address':b['address']+' ('+b['addressStructured']['postalCode']+')'}
 business=''.join(f'<div><dt>{label}</dt><dd>{esc(details.get(k) or "확인 중")}</dd></div>' for k,label in [('name','상호'),('representative','대표자'),('registrationNumber','사업자등록번호'),('address','사업장 주소'),('mailOrderNumber','통신판매업 신고번호')])
 contacts=[(b.get('phone'),'대표 문의'),(b.get('secondaryPhone'),'추가 연락처')]
 business+='<div class="business-phones"><dt>문의 연락처</dt><dd>'+''.join(f'<a href="tel:{esc(number)}" data-event="inquiry_click" data-placement="business">{esc(number)} <small>{label}</small></a>' for number,label in contacts if number)+'</dd></div>'
 schema=[{'@type':'Organization','@id':BASE+'#organization','name':'코코나라','url':BASE,'sameAs':C['sameAs']},{'@type':'WebSite','@id':BASE+'#website','name':'우도 코코나라','url':BASE,'inLanguage':'ko-KR','publisher':{'@id':BASE+'#organization'}},{'@type':'WebPage','@id':canonical+'#webpage','url':canonical,'name':p['title'],'description':p['description'],'inLanguage':'ko-KR','isPartOf':{'@id':BASE+'#website'},'dateModified':p['updatedAt'],'publisher':{'@id':BASE+'#organization'}}]
 # Publish confirmed business details without asserting a fixed monthly closing time.
 schema[0].update(telephone=b['phone'],address=b['addressStructured'],taxID=b['registrationNumber'])
 schema[0]['contactPoint']=[{'@type':'ContactPoint','telephone':number,'contactType':'customer service'} for number,label in contacts if number]
 if route in ['','udo-electric-car/','udo-scooter/']:
  models=['fami','open'] if route=='udo-electric-car/' else ['coco'] if route else ['coco','fami','open']
  offers=[{'@type':'Offer','name':C['pricing']['vehicles'][m]['name']+' 정상가 대여','price':C['pricing']['vehicles'][m]['regular'],'priceCurrency':'KRW','itemOffered':{'@type':'Service','name':C['pricing']['vehicles'][m]['name']+' 대여','description':C['pricing']['rentalPeriod']}} for m in models]
  schema.append({'@type':'Service','name':'코코나라 '+(p['label'] if route else '우도 전기차·스쿠터')+' 대여','url':canonical,'provider':{'@id':BASE+'#organization'},'areaServed':{'@type':'Place','name':'우도'},'hasOfferCatalog':{'@type':'OfferCatalog','name':'정상 대여 요금','itemListElement':offers}})
 if route=='faq/':
  schema.append({'@type':'FAQPage','@id':canonical+'#questions','mainEntity':[{'@type':'Question','name':q,'acceptedAnswer':{'@type':'Answer','text':a}} for _,items in json.loads((ROOT/'content/faq.json').read_text()) for q,a,*_ in items]})
 if route and not p.get('noindex'):schema.append({'@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem','position':1,'name':'코코나라','item':BASE},{'@type':'ListItem','position':2,'name':p['label'],'item':canonical}]})
 if route in ('udo-scooter/','udo-electric-car/'):
  label='1인승 코코' if route=='udo-scooter/' else '2인승 파미·오픈카'
  trail=next(item for item in schema if item['@type']=='BreadcrumbList')
  crumbs=trail['itemListElement']
  crumbs[0]['name']='코코나라 홈'
  crumbs[1].update(position=3,name=label)
  crumbs.insert(1,{'@type':'ListItem','position':2,'name':'차량 비교','item':BASE+'#vehicles'})
  trail['@id']=canonical+'#breadcrumb'
  schema[2]['breadcrumb']={'@id':canonical+'#breadcrumb'}
 if not route:
  film_version='?v=a27ae4c5'  # guide.udosignature.com media revision
  film={'@type':'VideoObject','@id':BASE+'#why-book','name':'우도 코코나라 | 우도에서 탈 차, 꼭 예약해야 할까요?',
        'description':'성수기에는 우도 전역에서 전기차와 스쿠터가 매진될 수 있어요. 일부 대여점의 현장 시간제 요금 예시와 코코나라 2인승 전기차 종일 예약 요금을 비교합니다.',
        'uploadDate':'2026-12-30T14:04:35+09:00','duration':'PT39S','inLanguage':'ko-KR',
        'thumbnailUrl':BASE+'assets/why-book-wide.webp','contentUrl':'https://guide.udosignature.com/promo/why-book-wide.mp4'+film_version,
        'publisher':{'@id':BASE+'#organization'},'isPartOf':{'@id':BASE+'#webpage'}}
  schema[2]['video']={'@id':film['@id']}
  schema.append(film)
 schema=enrich(schema,C,route,p)
 body=(ROOT/'src'/p['file']).read_text().replace('{{REFUND}}',(ROOT/'src/refund.fragment.html').read_text())
 if route=='location/':body=body.replace('/assets/harbor.mp4', asset_url('assets/harbor.mp4'))
 if route=='reviews/':body=body.replace('<!--BLOG_FEED-->',blog_feed('코코나라',asset_url('assets/blog-posts.json')))
 if not route:
  body=body.replace('{{BOARDWALK}}',read('boardwalk'))
  for layout in ('wide','tall'):
   film_path=f'/promo/why-book-{layout}.mp4'
   body=body.replace(film_path,film_path+film_version)
   poster=f'assets/why-book-{layout}.webp'
   body=body.replace('/'+poster,asset_url(poster))
 if route=='reservation/':
  cast=''.join(f'<span class="ride-frame on-{key}">{art(key)}</span>' for key in LINKS)
  body=body.replace('{{RIDE_GUIDE}}',read('ride-guide')).replace('{{DAY_DRIVE}}',read('coastal-road').replace('{{CAST}}',cast))
 if route=='faq/':
  mascot='<img src="/assets/udo/coco-still.webp" width="336" height="300" alt="스쿠터를 탄 똘똘씨">'
  body=body.replace('{{HELP_ROAD}}',read('coastal-road').replace('{{CAST}}',mascot))
 if route=='training/':body=body.replace('{{LESSONS}}',lesson_rows())
 if route in ('','training/'):body=body.replace('{{CINEMA}}',read('cinema'))
 body=components(body,route,C,read)
 if route in ('udo-scooter/','udo-electric-car/'):
  body=f'''<nav class="wrap vehicle-path" aria-label="현재 위치">
    <a href="/">코코나라 홈</a><span aria-hidden="true">›</span>
    <a href="/#vehicles">차량 비교</a><span aria-hidden="true">›</span>
    <strong aria-current="page">{label}</strong>
  </nav>'''+body
  body+='<div id="questions" class="wrap detail-next"><a href="/#vehicles">[[icon:arrow-left]] 세 차종 비교</a><a href="/faq/">자주 묻는 질문 [[icon:arrow-right]]</a></div>'
 if route in ('','udo-electric-car/','udo-scooter/','location/','udo-ferry/','reservation/'):
  closures=''.join(f'<p class="closure" data-closure="{cl["date"]}" hidden>{cl["date"].replace("-",".")} 코코나라 휴무 · <a href="{cl["source"]}">네이버 영업일 확인</a></p>' for cl in C.get('closures',[]))
  if closures:
   # Resolve the banner before parsing the main content, then let site.js maintain it at midnight.
   body=closures+('<script>(()=>{const day=new Date(Date.now()+32400000).toISOString().slice(0,10);'
       'document.querySelectorAll("[data-closure]").forEach(row=>{row.hidden=row.dataset.closure<day})})()</script>')+body
 replacements={'BASE':PATH,'RETURN_TABLE':read('return-table'),'COMMON_LIMITS':read('common-limits'),'COUPLE':couple_photo(False),'REFUND':read('refund.fragment'),'FAQ':faq_content(),'INQUIRY':C['inquiryUrl']}
 for k,v in replacements.items():body=body.replace('{{'+k+'}}',v)
 verification=f'<meta name="naver-site-verification" content="{esc(C["naverVerification"])}">' if C['naverVerification'] else ''
 verification+=f'<meta name="google-site-verification" content="{esc(C["googleVerification"])}">' if C.get("googleVerification") else ""
 extras=f'<link rel="stylesheet" href="{asset_url("assets/visitor-count.css")}"><script src="{asset_url("assets/visitor-count.js")}" defer></script>'
 if route=='udo-ferry/':extras+=f'<meta name="udosignature-ferry-source" content="{esc(C["ferrySource"])}">'
 if route=='udo-ferry/':extras+=f'<script src="{asset_url("assets/ferry.js")}" defer></script>'
 if route=='udo-ferry/':
  extras+=f'<link rel="stylesheet" href="{asset_url("assets/travel.css")}">'
 if route=='refund/':extras+=f'<script src="{asset_url("assets/guest-booking.js")}" defer></script>'
 if route=='reservation/':extras+=f'<script src="{asset_url("assets/booking.js")}" defer></script>'
 if route=='reviews/':extras+=f'<script src="{asset_url("assets/blog.js")}" defer></script><link rel="stylesheet" href="{asset_url("assets/blog.css")}">'
 if route=='reviews/':extras+=f'<script src="{asset_url("assets/reviews.js")}" defer></script>'
 if route=='location/':extras+=f'<script src="{asset_url("assets/voyage.js")}" defer></script>'
 if route=='faq/':extras+=f'<script src="{asset_url("assets/help.js")}" defer></script>'
 extras+=f'<script src="{asset_url("assets/basket.js")}" defer></script><script src="{asset_url("assets/rental.js")}" defer></script>'
 if route in ('','training/'):
  extras+=f'<script src="{asset_url("assets/drive.js")}" defer></script>'
 extras+=f'<script src="{asset_url("assets/navigation.js")}" defer></script><script src="{asset_url("assets/reveal.js")}" defer></script>'
 showroom=''
 extras+=f'<link rel="stylesheet" href="{asset_url("assets/island-family.css")}"><script src="{asset_url("assets/island-family.js")}" defer></script>'
 showroom+=f'<link rel="stylesheet" href="{asset_url("assets/reservation.css")}">'
 showroom+=f'<link rel="stylesheet" href="{asset_url("assets/catalog.css")}">'
 if route in ('udo-ferry/','refund/'):
  showroom+=f'<link rel="stylesheet" href="{asset_url("assets/guidesteps.css")}">'
 page_style={'udo-scooter/':'model','udo-electric-car/':'model','':'home','training/':'home','faq/':'help','location/':'voyage','reservation/':'booking'}.get(route)
 if page_style:showroom+=f'<link rel="stylesheet" href="{asset_url("assets/"+page_style+".css")}">'
 if route in ('reservation/','training/','faq/'):
  showroom+=f'<link rel="stylesheet" href="{asset_url("assets/coast-motion.css")}">'
 if route=='reviews/':showroom+=f'<link rel="stylesheet" href="{asset_url("assets/reviews.css")}">'
 showroom+=f'<link rel="stylesheet" href="{asset_url("assets/directions.css")}">'
 showroom+=f'<link rel="stylesheet" href="{asset_url("assets/kakao.css")}">'
 header=family('coco', not route)+read('header').replace('{{NAV}}',nav)
 footer=read('footer').replace('{{COUNTER}}',widget(C['visitorCounter']['site'],PATH,route=='404.html')).replace('{{BUSINESS}}',business).replace('{{HOURS}}',esc(b["openingHours"]))
 address=b['address'].removeprefix(b['addressStructured']['addressRegion']+' ')
 directions=read('directions').replace('{{ADDRESS}}',esc(address)).replace('{{MAP}}',esc(C['mapUrl']))
 credits=' · <a href="/assets/why-book-credits.txt" target="_blank" rel="noopener">영상 제작 정보</a>' if not route else ''
 footer=footer.replace('{{DIRECTIONS}}',directions).replace('{{FILM_CREDITS}}',credits)
 extras+=f'<script src="{asset_url("assets/account.js")}" defer></script>'
 support=read('kakao')
 header,body,footer=(symbols(with_kakao(part,C,support)) for part in (header,body,footer))
 header=account_links(header, BASE if route=='404.html' else canonical)
 body=account_links(body, canonical)
 assert '[[icon:' not in header+body+footer
 # The same card describes the page in previews and the WebPage node.
 card,alt={
  "reservation/":("reservation","우도 해안도로를 달리는 분홍색 파미"),
  "reviews/":("reviews","바다가 보이는 우도 해안도로를 스쿠터로 달리는 여행자들"),
  "training/":("training","우도 해안도로를 달리는 코코 전기스쿠터"),
  "faq/":("faq","바닷가의 핑크색 파미와 질문 말풍선 그림"),
  "refund/":("refund","우도행 여객선과 예약 변경 달력 그림"),
  'location/':('location','하우목동항 앞 코코나라 매장 입구와 차량 수령대'),
  'udo-electric-car/':('car','우도 해안도로 위 2인승 파미와 오픈카 일러스트'),
  'udo-scooter/':('scooter','각자 1인승 코코를 타고 우도 해안도로를 달리는 두 사람 일러스트')
 }.get(route,('home','우도 해안도로 위 코코나라 2인승 파미와 1인승 코코 일러스트'))
 image=BASE+'assets/share-'+card+'.jpg'
 schema[2]['primaryImageOfPage']={'@type':'ImageObject','url':image,'caption':alt,'width':1280,'height':720}
 extras+='<meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1280"><meta property="og:image:height" content="720">'
 schema[2]['inLanguage']='ko-KR'
 extras+=f'<link rel="alternate" type="application/json" title="코코나라 대여 안내 데이터" href="/guide.json"><meta property="og:image:alt" content="{alt}"><meta name="twitter:image" content="{image}"><meta name="twitter:image:alt" content="{alt}">'
 return f'''<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>{esc(p['title'])}</title><meta name="description" content="{esc(p['description'])}"><meta name="robots" content="{'noindex, follow' if p.get('noindex') else 'index, follow, max-image-preview:large'}"><link rel="canonical" href="{canonical}"><meta property="og:type" content="website"><meta property="og:locale" content="ko_KR"><meta property="og:site_name" content="우도 코코나라"><meta property="og:title" content="{esc(p['title'])}"><meta property="og:description" content="{esc(p['description'])}"><meta property="og:url" content="{canonical}"><meta property="og:image" content="{image}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{esc(p['title'])}"><meta name="twitter:description" content="{esc(p['description'])}"><meta name="theme-color" content="#ffffff">{verification}<link rel="icon" href="{asset_url('assets/favicon.svg')}" type="image/svg+xml"><link rel="preload" href="{asset_url('assets/fonts/CocoTitle-Regular.woff2')}" as="font" type="font/woff2" crossorigin><script src="{asset_url('assets/route.js')}"></script><script src="{asset_url('assets/site.js')}" defer></script><script src="{asset_url('assets/island.js')}" defer></script>{extras}<link rel="stylesheet" href="{asset_url('assets/site.css')}">{showroom}<script type="application/ld+json">{json.dumps({'@context':'https://schema.org','@graph':schema},ensure_ascii=False).replace('<',chr(92)+'u003c')}</script></head><body data-page="{route or 'home'}"><a class="skip" href="#main">본문 바로가기</a>{header}<main id="main" tabindex="-1">{body}</main>{footer}</body></html>'''
for route,p in PAGES.items():
 target=D/route if route.endswith('.html') else D/route/'index.html';target.parent.mkdir(parents=True,exist_ok=True);target.write_text(render(route,p))
facts={'name':C['name'],'url':BASE,'language':'ko','lastUpdated':PAGES['']['updatedAt'],'currency':'KRW',
 'knownExceptions':C['closures'],'pricing':C['pricing'],'conditions':C['rules'],'store':{k:C['business'][k] for k in ('address','phone','openingHours')},
 'booking':{'url':BASE+'reservation/','enabled':True,'status':'request_on_site','instantConfirmation':False,'onlinePayment':False,'notice':'홈페이지에서 이용일별 접수 여부를 확인하세요. 접수가 열려 있을 때 ‘예약 신청’은 매장 확인 후 확정되며 ‘결제하기’는 대여료 전액 결제 후 확정됩니다. 가상계좌는 기한 내 입금이 필요합니다.'},
 'pages':{p['label']:BASE+r for r,p in PAGES.items() if not p.get('noindex')},
 'pickupAndReturn':BASE+'location/#voyage','returnDeadline':BASE+'reservation/#return-deadline','map':C['mapUrl'],'talk':C['inquiryUrl']}
facts['training']=[dict(model=v, title=C['pricing']['vehicles'][v]['name']+' 교육영상',
 url=BASE+'training/#lesson-'+v, duration=values[0]) for v,values in LESSONS.items()]
facts['store']['postalCode']=C['business']['addressStructured']['postalCode']
# The public guide lists examples, never claims about stock or eligibility.
v=C['pricing']['vehicles']
facts['groups']={'url':BASE+'faq/','maxSeatsPerVehicle':max(t['seats'] for t in v.values()),
 'notice':'3인승·4인승은 대여하지 않습니다. 아래는 종일 정상가 예시이며 운전자와 동승자의 탑승 조건을 별도로 확인해야 합니다.',
 'examples':[{'people':num,'vehicles':cars,'drivers':sum(cars.values()),
              'totalKRW':sum(v[model]['regular']*qty for model,qty in cars.items())}
             for num,cars in [(3,{'fami':1,'coco':1}),(4,{'fami':2})]]}
(D/'guide.json').write_text(json.dumps(facts,ensure_ascii=False,indent=2)+'\n')
urls=[(BASE+r,p['updatedAt']) for r,p in PAGES.items() if not p.get('noindex')]
(D/'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join('<url><loc>'+esc(u)+'</loc><lastmod>'+date+'</lastmod></url>' for u,date in urls)+'</urlset>\n')
(D/'robots.txt').write_text('# Coconara public website — udosignature.com\nUser-agent: *\nAllow: /\nSitemap: '+BASE+'sitemap.xml\n')
# IndexNow proof is scoped to this project path; it grants no repository or database access.
key=C.get('indexNowKey')
if key:
 import re
 assert re.fullmatch(r'[a-fA-F0-9-]{8,128}',key)
 (D/(key+'.txt')).write_text(key,encoding='utf-8')
(D/'.nojekyll').touch()
domain=C.get('customDomain')
if domain:
 assert domain==urlparse(BASE).hostname and PATH=='/', 'Custom domain must match the canonical origin'
 (D/'CNAME').write_text(domain+'\n')
else:
 (D/'CNAME').unlink(missing_ok=True)
print('Built',len(PAGES),'static HTML pages for',BASE)
