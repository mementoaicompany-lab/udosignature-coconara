"""Dependency-free static build. Edit src/, site.config.json and assets/, then python3 build.py."""
from pathlib import Path
from island_family import family
from symbols import symbols
from visitor_widget import widget
import json,html,shutil,hashlib
from channel import product_link
from rental import components
from map_builder import render_map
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
shutil.copytree(ROOT/'assets',D/'assets')
shutil.copyfile(ROOT/'favicon.ico',D/'favicon.ico')
def esc(s):return html.escape(str(s),quote=True)
def url(p=''):return PATH+p.lstrip('/')
def link(p):return url(p)
def asset_url(name):return url(name)+'?v='+hashlib.sha256((ROOT/name).read_bytes()).hexdigest()[:12]
def read(name):
 return (ROOT/'src'/(name+'.html')).read_text()
def tagged(route,placement):
 return product_link(C['bookingUrl'],'coconara',(route.strip('/') or 'home')+'.'+placement)
def book_link(route,label,placement):
 text=f'<span id="picker-label">{esc(label)}</span>' if placement=='picker' else esc(label)
 return (f'<a class="btn book" href="{esc(tagged(route,placement))}" target="_blank" rel="noopener noreferrer" '
         f'data-event="booking_click" data-placement="{placement}">{text}<svg class="ui-icon" aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19 19 5 M6 5h13v13"/></svg></a>')

def couple_photo(lazy=True):
 return f'<img src="{url("assets/couple-coast-1280.webp")}" srcset="{url("assets/couple-coast-640.webp")} 640w, {url("assets/couple-coast-1280.webp")} 1280w" sizes="(max-width:760px) calc(100vw - 36px), 640px" width="1280" height="853" alt="우도 바닷가에서 헬멧을 쓰고 각자 전기스쿠터를 타는 코코나라 캐릭터 일러스트" loading="{"lazy" if lazy else "eager"}" {"fetchpriority=high" if not lazy else ""}>'

def faq_content():
 groups=json.loads((ROOT/'content/faq.json').read_text())
 return ''.join('<section class="section wrap faq-group"><div class="faq"><h2>'+esc(label)+'</h2>'+''.join('<details><summary>'+esc(q)+'</summary><p>'+esc(a)+'</p></details>' for q,a in items)+'</div></section>' for label,items in groups)

PAGES=json.loads((ROOT/'seo.pages.json').read_text())
def render(route,p):
 canonical=BASE+route
 if p.get('redirect'):
  target=p['redirect']
  return f'<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1, viewport-fit=cover"><title>{esc(p["title"])}</title><meta name="description" content="{esc(p["description"])}"><meta name="robots" content="noindex,follow"><link rel="canonical" href="{target}"><meta http-equiv="refresh" content="0;url={target}"></head><body><h1>우도여행 안내의 새 주소입니다.</h1><a href="{target}">새 우도여행 홈페이지에서 계속 보기</a><script>location.replace({json.dumps(target)}+location.search+location.hash)</script></body></html>'
 def booking(label='네이버 상품 예약',placement='content'):
  return book_link(route,label,placement)
 def navlink(r,label):
  return f'<a href="{url(r)}" data-event="content_click" data-placement="category" {"aria-current=page" if r==route else ""}>{label}</a>'
 nav=''.join(navlink(r,label) for r,label in [('udo-scooter/','스쿠터'),('udo-electric-car/','전기차'),('partners/','제휴 혜택')])
 guide_routes=[('udo/','우도 여행'),('udo-ferry/','배시간'),('faq/','Q&A'),('refund/','취소·환불')]
 guide_links=''.join(navlink(r,label) for r,label in guide_routes)
 active=route in dict(guide_routes)
 nav+=f'<details class="nav-guide" data-active="{str(active).lower()}"><summary>이용 안내<span class="nav-chevron" aria-hidden="true"></span></summary><div class="nav-guide-menu">{guide_links}</div></details>'
 nav+=''.join(navlink(r,label) for r,label in [('location/','오시는 길')])
 b=C['business']
 details={**b,'address':b['address']+' ('+b['addressStructured']['postalCode']+')'}
 business=''.join(f'<div><dt>{label}</dt><dd>{esc(details.get(k) or "확인 중")}</dd></div>' for k,label in [('name','상호'),('representative','대표자'),('registrationNumber','사업자등록번호'),('address','사업장 주소'),('mailOrderNumber','통신판매업 신고번호')])
 contacts=[(b.get('phone'),'대표 문의'),(b.get('secondaryPhone'),'추가 연락처')]
 business+='<div class="business-phones"><dt>문의 연락처</dt><dd>'+''.join(f'<a href="tel:{esc(number)}" data-event="inquiry_click" data-placement="business">{esc(number)} <small>{label}</small></a>' for number,label in contacts if number)+'</dd></div>'
 schema=[{'@type':'Organization','@id':BASE+'#organization','name':'코코나라','url':BASE,'sameAs':C['sameAs']},{'@type':'WebSite','@id':BASE+'#website','name':'코코나라 우도 전기차·스쿠터','url':BASE,'inLanguage':'ko-KR','publisher':{'@id':BASE+'#organization'}},{'@type':'WebPage','@id':canonical+'#webpage','url':canonical,'name':p['title'],'description':p['description'],'inLanguage':'ko-KR','isPartOf':{'@id':BASE+'#website'},'dateModified':p['updatedAt'],'publisher':{'@id':BASE+'#organization'}}]
 # Publish confirmed business details without asserting a fixed monthly closing time.
 schema[0].update(telephone=b['phone'],address=b['addressStructured'],taxID=b['registrationNumber'])
 schema[0]['contactPoint']=[{'@type':'ContactPoint','telephone':number,'contactType':'customer service'} for number,label in contacts if number]
 if route in ['','udo-electric-car/','udo-scooter/']:
  models=['fami','open'] if route=='udo-electric-car/' else ['coco'] if route else ['coco','fami','open']
  offers=[{'@type':'Offer','name':C['pricing']['vehicles'][m]['name']+' 정상가 대여','price':C['pricing']['vehicles'][m]['regular'],'priceCurrency':'KRW','url':tagged(route,'product'),'itemOffered':{'@type':'Service','name':C['pricing']['vehicles'][m]['name']+' 대여','description':C['pricing']['rentalPeriod']}} for m in models]
  schema.append({'@type':'Service','name':'코코나라 '+(p['label'] if route else '우도 전기차·스쿠터')+' 대여','url':canonical,'provider':{'@id':BASE+'#organization'},'areaServed':{'@type':'Place','name':'우도'},'hasOfferCatalog':{'@type':'OfferCatalog','name':'정상 대여 요금','itemListElement':offers}})
 if route=='faq/':
  schema.append({'@type':'FAQPage','@id':canonical+'#questions','mainEntity':[{'@type':'Question','name':q,'acceptedAnswer':{'@type':'Answer','text':a}} for _,items in json.loads((ROOT/'content/faq.json').read_text()) for q,a in items]})
 if route and not p.get('noindex'):schema.append({'@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem','position':1,'name':'코코나라','item':BASE},{'@type':'ListItem','position':2,'name':p['label'],'item':canonical}]})
 schema=enrich(schema,C,route,p)
 body=(ROOT/'src'/p['file']).read_text().replace('{{REFUND}}',(ROOT/'src/refund.fragment.html').read_text())
 if '{{TRAVEL_MAP}}' in body:body=body.replace('{{TRAVEL_MAP}}',render_map(PATH))
 body=components(body,route,C,booking,read)
 if route in ('udo-scooter/','udo-electric-car/'):
  faq=json.loads((ROOT/'content/faq.json').read_text())
  indices=[(1,2),(3,0),(1,8)] if route=='udo-scooter/' else [(1,3),(1,4),(1,5)]
  questions=[faq[i][1][j] for i,j in indices]
  body+='<section id="questions" class="wrap section model-questions"><h2>예약 전 자주 묻는 질문</h2><div>'+''.join(f'<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q,a in questions)+'</div></section>'
  schema.append({'@type':'FAQPage','@id':canonical+'#questions','isPartOf':{'@id':canonical+'#webpage'},'mainEntity':[{'@type':'Question','name':q,'acceptedAnswer':{'@type':'Answer','text':a}} for q,a in questions]})
 if route in ('','udo-electric-car/','udo-scooter/','location/','udo-ferry/'):
  closures=''.join(f'<p class="closure" data-closure="{cl["date"]}" hidden>{cl["date"].replace("-",".")} 코코나라 휴무 · <a href="{cl["source"]}">네이버 영업일 확인</a></p>' for cl in C.get('closures',[]))
  if closures:
   # Resolve the banner before parsing the main content, then let site.js maintain it at midnight.
   body=closures+('<script>(()=>{const day=new Date(Date.now()+32400000).toISOString().slice(0,10);'
       'document.querySelectorAll("[data-closure]").forEach(row=>{row.hidden=row.dataset.closure<day})})()</script>')+body
 replacements={'BASE':PATH,'BOOKING':booking(),'GUIDE':C['guideUrl'],'CONDITIONS':read('conditions'),'COUPLE':couple_photo(False),'REFUND':read('refund.fragment'),'FAQ':faq_content(),'INQUIRY':C['inquiryUrl']}
 for k,v in replacements.items():body=body.replace('{{'+k+'}}',v)
 verification=f'<meta name="naver-site-verification" content="{esc(C["naverVerification"])}">' if C['naverVerification'] else ''
 verification+=f'<meta name="google-site-verification" content="{esc(C["googleVerification"])}">' if C.get("googleVerification") else ""
 extras=f'<link rel="stylesheet" href="{asset_url("assets/visitor-count.css")}"><script src="{asset_url("assets/visitor-count.js")}" defer></script>'
 if route=='udo-ferry/':extras+=f'<meta name="udosignature-ferry-source" content="{esc(C["ferrySource"])}">'
 if route=='udo-ferry/':extras+=f'<script src="{asset_url("assets/ferry.js")}" defer></script>'
 if route in ['udo/','udo-course/']:extras+=f'<script src="{asset_url("assets/travel-map.js")}" defer></script>'
 if route in ('udo/','udo-ferry/'):
  extras+=f'<link rel="stylesheet" href="{asset_url("assets/travel.css")}">'
 if route in ('','faq/','udo-scooter/','udo-electric-car/'):
  extras+=f'<script src="{asset_url("assets/rental.js")}" defer></script>'
 extras+=f'<script src="{asset_url("assets/navigation.js")}" defer></script><script src="{asset_url("assets/reveal.js")}" defer></script>'
 extras+=f'<link rel="stylesheet" href="{asset_url("assets/island-family.css")}"><script src="{asset_url("assets/island-family.js")}" defer></script>'
 if route: nav+=navlink('customer-guide/','예약 고객 안내')
 headlink=booking("네이버 예약","header") if route else '<a class="head-map" href="/customer-guide/" data-event="guide_click">[[icon:ticket-percent]] 예약 고객 안내</a>'
 header=family('coco', not route)+read('header').replace('{{NAV}}',nav).replace('{{HEADBOOK}}',headlink)
 footer=read('footer').replace('{{COUNTER}}',widget(C['visitorCounter']['site'],PATH,route=='404.html')).replace('{{BUSINESS}}',business).replace('{{HOURS}}',esc(b["openingHours"])).replace('{{INQUIRY}}',C['inquiryUrl']).replace('{{MOBILEBOOK}}',booking('네이버 예약','mobile'))
 if not p.get('noindex'):
  body+=(f'<div class="wrap editorial-source"><p>코코나라 매장 안내 · <time datetime="{p["updatedAt"]}">{p["updatedAt"]}</time> 수정</p>'
         f'<p><a href="{C["inquiryUrl"]}" data-event="inquiry_click">톡톡 문의</a> <a href="tel:{b["phone"]}">{b["phone"]}</a></p></div>')
 if route=='customer-guide/':
  footer=''
  header+=f'<div hidden>{widget(C["visitorCounter"]["site"],PATH)}</div>'
 header,body,footer=map(symbols,(header,body,footer))
 assert '[[icon:' not in header+body+footer
 # The same card describes the page in previews and the WebPage node.
 card,alt={
  "faq/":("faq","바닷가의 핑크색 파미와 질문 말풍선 그림"),
  "refund/":("refund","우도행 여객선과 예약 변경 달력 그림"),
  'partners/':('partners','달콤아재의 한라봉과 우도땅콩 아이스크림'),
  'location/':('location','하우목동항 앞 코코나라 매장 입구와 차량 수령대'),
  'udo-electric-car/':('car','우도 해안도로 위 2인승 파미와 오픈카 일러스트'),
  'udo-scooter/':('scooter','각자 1인승 코코를 타고 우도 해안도로를 달리는 두 사람 일러스트')
 }.get(route,('home','우도 해안도로 위 코코나라 2인승 파미와 1인승 코코 일러스트'))
 image=BASE+'assets/share-'+card+'.jpg'
 schema[2]['primaryImageOfPage']={'@type':'ImageObject','url':image,'caption':alt,'width':1280,'height':720}
 extras+='<meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1280"><meta property="og:image:height" content="720">'
 schema[2]['inLanguage']='ko-KR'
 extras+=f'<link rel="alternate" type="application/json" title="코코나라 대여 안내 데이터" href="/guide.json"><meta property="og:image:alt" content="{alt}"><meta name="twitter:image" content="{image}"><meta name="twitter:image:alt" content="{alt}">'
 return f'''<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>{esc(p['title'])}</title><meta name="description" content="{esc(p['description'])}"><meta name="robots" content="{'noindex, follow' if p.get('noindex') else 'index, follow, max-image-preview:large'}"><link rel="canonical" href="{canonical}"><meta property="og:type" content="website"><meta property="og:locale" content="ko_KR"><meta property="og:site_name" content="코코나라"><meta property="og:title" content="{esc(p['title'])}"><meta property="og:description" content="{esc(p['description'])}"><meta property="og:url" content="{canonical}"><meta property="og:image" content="{image}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{esc(p['title'])}"><meta name="twitter:description" content="{esc(p['description'])}"><meta name="theme-color" content="#ffffff">{verification}<link rel="icon" href="{asset_url('assets/favicon.svg')}" type="image/svg+xml"><link rel="preload" href="{url('assets/fonts/CocoTitle-Regular.woff2')}" as="font" type="font/woff2" crossorigin><script src="{asset_url('assets/site.js')}" defer></script><script src="{asset_url('assets/island.js')}" defer></script>{extras}<link rel="stylesheet" href="{asset_url('assets/site.css')}"><script type="application/ld+json">{json.dumps({'@context':'https://schema.org','@graph':schema},ensure_ascii=False).replace('<',chr(92)+'u003c')}</script></head><body data-page="{route or 'home'}"><a class="skip" href="#main">본문 바로가기</a>{header}<main id="main" tabindex="-1">{body}</main>{footer}</body></html>'''
for route,p in PAGES.items():
 target=D/route if route.endswith('.html') else D/route/'index.html';target.parent.mkdir(parents=True,exist_ok=True);target.write_text(render(route,p))
facts={'name':C['name'],'url':BASE,'language':'ko','lastUpdated':PAGES['']['updatedAt'],'currency':'KRW',
 'knownExceptions':C['closures'],'pricing':C['pricing'],'conditions':C['rules'],'store':{k:C['business'][k] for k in ('address','phone','openingHours')},
 'booking':{'product':tagged('','guide'),'notice':'네이버에서 하우목동항행 배 탑승시각을 먼저 입력한 뒤 이용일과 차종, 대수를 선택하세요. 배표는 별도입니다. 실시간 재고 제공 및 자동 예약은 지원하지 않습니다.'},
 'pages':{p['label']:BASE+r for r,p in PAGES.items() if not p.get('noindex')},
 'ferry':'https://ferry.udosignature.com/','partners':BASE+'partners/','map':C['mapUrl'],'talk':C['inquiryUrl']}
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
