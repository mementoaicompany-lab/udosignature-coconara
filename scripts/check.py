"""Deployment checks: SEO, cross-page fragments, redirect targets, isolation and assets."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlparse,quote,unquote,urljoin
import json,re,xml.etree.ElementTree as ET
R=Path(__file__).resolve().parents[1];D=R/'docs';C=json.loads((R/'site.config.json').read_text());BASE=C['baseUrl'];prefix=urlparse(BASE).path
meta=json.loads((R/('pages.json' if (R/'pages.json').exists() else 'seo.pages.json')).read_text());errors=[]
PLACE_REVIEW='https://m.place.naver.com/place/1159900207/review/visitor'
STORE_REVIEW='https://smartstore.naver.com/udorent/products/5482331427#REVIEW'
class Page(HTMLParser):
 def __init__(self,s):super().__init__();self.tags=[];self.ids=[];self.feed(s)
 def handle_starttag(self,t,attrs):
  a=dict(attrs);self.tags.append((t,a))
  if a.get('id'):self.ids.append(a['id'])
def check(test,message):
 if not test:errors.append(message)
files={p:Page(p.read_text()) for p in D.rglob('*.html')};titles=[];descs=[];refs=0
for route,m in meta.items():
 path=D/route if route.endswith('.html') else D/route/'index.html';check(path.exists(),'Missing route: '+route)
 if not path.exists():continue
 s=path.read_text();p=files[path];redirect=m.get('redirect');canonical=BASE+(redirect or route)
 check(len(re.findall(r'<h1(?:\s[^>]*)?>',s))==1,route+': H1')
 if not redirect:
  channel='https://pf.kakao.com/_xnYtSn'
  contacts=[a for t,a in p.tags if t=='a' and a.get('href','').startswith('https://pf.kakao.com/')]
  check(all(a['href'] in (channel+'/chat',channel+'/friend') and a.get('target')=='_blank'
            and {'noopener','noreferrer'}<=set(a.get('rel','').split()) for a in contacts),route+': unexpected Kakao destination or referrer')
  for label in ('kakao-quick','kakao-chat','kakao-follow','kakao-bag'):
   check(any(label in a.get('class','').split() and a['href']==channel+('/friend' if label=='kakao-follow' else '/chat')
             for a in contacts),route+': missing '+label)
 check('{{' not in s,route+': unresolved template');check(len(p.ids)==len(set(p.ids)),route+': duplicate ID')
 check(sum(t=='title' for t,a in p.tags)==1,route+': duplicate title element')
 titles.append(re.search(r'<title>(.*?)</title>',s).group(1))
 desc=[a['content'] for t,a in p.tags if t=='meta' and a.get('name')=='description'];check(len(desc)==1,route+': description');descs+=desc if not redirect else []
 can=[a.get('href') for t,a in p.tags if t=='link' and a.get('rel')=='canonical'];check(can==[canonical],route+': canonical')
 robots=[a.get('content','') for t,a in p.tags if t=='meta' and a.get('name')=='robots'];check(len(robots)==1 and (('noindex' in robots[0])==bool(C.get('private') or m.get('noindex') or redirect)),route+': indexing policy')
 # Cross-store navigation belongs exclusively to the signature route bar.
 local=re.sub(r'<nav class="udo-route"[^>]*>.*?</nav>', '',s,flags=re.S)
 if not redirect:
  check(local!=s,route+': missing shared route bar')
  for fragment in ('', '#basket') + (('#selection',) if route=='reservation/' else ()):
   destination=quote((BASE if route=='404.html' else canonical)+fragment,safe='')
   member=f'href="https://account.udosignature.com/?returnTo={destination}"'
   check(local.count(member)==1,route+': missing or invalid account link '+fragment)
   local=local.replace(member,'')
   if not fragment:
    orders=f'href="https://account.udosignature.com/orders/?returnTo={destination}"'
    check(local.count(orders)==1, route+': missing or invalid history link')
    local=local.replace(orders,'')
 if route=='refund/':
  member_history='href="https://account.udosignature.com/orders/?returnTo=https%3A%2F%2Fcoconara.udosignature.com%2F"'
  check(local.count(member_history)==1,'Member cancellation link')
  local=local.replace(member_history,'')
 for marker in ('id="guest-booking"','/assets/guest-booking.js?'):
  check(s.count(marker)==int(route=='refund/'),route+': guest lookup isolation '+marker)
 if route=='privacy/':
  account_notice='href="https://account.udosignature.com/privacy/"'
  check(local.count(account_notice)==1,'Member privacy notice')
  local=local.replace(account_notice,'')
 if route=='reviews/':
  # A third-party post title can name multiple stores on the author's route.
  local,count=re.subn(r'<a class="blog-entry" href="https://blog\.naver\.com/[\w.-]+/\d+" target="_blank" rel="noopener noreferrer nofollow">.*?</a>','',local)
  check(count==5,'Latest attributed blog links')
 if route not in ('','faq/','training/'):
  check(not re.search(r'달콤아재|훈데르트|섬소나이|우도\s*시그니처|제휴|쿠폰',local),route+': unrelated promotion')
 if route=='':
  check(s.count('class="ticket-ink"')==3,'All three coupon stamps')
 if route=='reservation/':
  boarding=re.search(r'<div id="booking-boarding">(.*?)</div>',local,re.S)
  check('guide.udosignature.com' not in local and '배 시간표와 매장 위치' not in local,'Removed reservation guide link')
  check(boarding and re.search(r'승선 전\s*하우목동항행인지.*?확인',boarding[1],re.S),'Reservation boarding destination reminder')
  check(boarding and re.search(r'<p id="booking-boarding-help">(?:(?!</p>).)*따로 연락',boarding[1],re.S),'Ferry time change guidance')
 if route=='training/':
  guide=re.search(r'<section class="lesson-guide".*?</section>',s,flags=re.S)
  check(guide and guide.start()>s.find('class="lesson-reminder"')>s.find('class="training-reel"')>=0 and 'href="https://guide.udosignature.com/"' in guide[0] and '안전한 곳에 정차' in s, 'Customer travel guide after lessons')
  check(guide and '가이드 홈페이지 열기' in guide[0] and '사장님이 직접 만든' in guide[0], 'Owner travel guide CTA')
  check(guide and '<img' not in guide[0] and all(marker in guide[0] for marker in ('달콤아재','종이 쿠폰','20%')), 'Text-only coupon note')
  local=local.replace('href="https://guide.udosignature.com/"','')
  local=re.sub(r'href="https://guide[.]udosignature[.]com/training/(?:fami|coco|open)[.]mp4[?]v=[0-9a-f]+"', '',local)
 if route=='':
  local=re.sub(r'href="https://guide[.]udosignature[.]com/(?:promo/coconara|broadcast/(?:exchange|change-days))[.]mp4"', '',local)
  local=re.sub(r'"contentUrl": "https://guide[.]udosignature[.]com/promo/why-book-wide[.]mp4[?]v=[0-9a-f]+"', '',local)
  local=re.sub(r'(?:href|data-tall)="https://guide[.]udosignature[.]com/promo/why-book-(?:wide|tall)[.]mp4[?]v=[0-9a-f]+"', '',local)
 check(not re.search(r'https?://(?!coconara\.)(?:[a-z0-9-]+\.)?udosignature\.com',local),route+': another brand website')
 # Only explicit first-party requests and reviews. No native form actions or checkout.
 forms=[a for t,a in p.tags if t=='form']
 submits=[a.get('id') for t,a in p.tags if t in ('button','input') and a.get('type','').lower()=='submit']
 form_id={'reviews/':'coco-review-form','reservation/':'booking-request','refund/':'guest-lookup'}.get(route)
 allowed={'id':form_id,'method':'dialog','autocomplete':'off'}
 if route in ('reservation/','refund/'):allowed['hidden']=None
 check(forms==([allowed] if form_id else []),route+': unexpected form')
 check(submits=={'reviews/':['visitor-send'],'refund/':['guest-find']}.get(route,[]),route+': unexpected submit button')
 for review_url in (PLACE_REVIEW,STORE_REVIEW):
  links=[a for t,a in p.tags if t=='a' and a.get('href')==review_url]
  check(len(links)==int(route=='reviews/') and all(a.get('target')=='_blank' and 'noopener' in a.get('rel','').split() for a in links),route+': check external review source '+review_url)
 commerce=s.replace('href="'+STORE_REVIEW+'"','',1) if route=='reviews/' else s
 check(not re.search(r'smartstore[.]naver|booking[.]naver|nt_detail|booking_click|checkout[.]js|formaction|m[.]place[.]naver[.]com/my/checkin|order[.]pay[.]naver[.]com/home',commerce,re.I),route+': external booking and checkout must remain disabled')
 for marker in ('id="reviews"','id="visitor-dialog"','/assets/reviews.js?','/assets/reviews.css?'):
  check(s.count(marker)==int(route=='reviews/'),route+': review board isolation '+marker)
 if redirect:
  check(redirect in meta and not meta[redirect].get('redirect'),route+': missing local redirect destination')
  check('location.replace' in s and 'http-equiv="refresh"' in s,route+': redirect fallback')
  # Both the browser refresh and the visible fallback must land on live content.
  targets=[a['href'] for tag,a in p.tags if tag=='a' and a.get('href')]
  refresh=[a['content'][6:] for tag,a in p.tags if tag=='meta' and a.get('content','').startswith('0;url=')]
  check(len(refresh)==1 and targets,route+': missing redirect choices')
  for href in targets+refresh:
   target=urlparse(urljoin(BASE+route,href))
   dest=D/target.path.removeprefix(prefix)/'index.html'
   check(target.netloc==urlparse(BASE).netloc and dest in files and
         (not target.fragment or unquote(target.fragment) in files[dest].ids),route+': broken redirect '+href)
 else:
  check('editorial-source' not in s and '코코나라 매장 안내 ·' not in s,route+': old revision line')
  footer=re.search(r'<footer class="site-footer">(.*?)</footer>',s,re.S)
  business=C['business']
  check(footer and all(item in footer[1] for item in (business['address'],business['openingHours'],'tel:'+business['phone'])),route+': store contact details in footer')
  address=business['address'].removeprefix(business['addressStructured']['addressRegion']+' ')
  check(footer and s.count('class="directions"')==1 and '/assets/directions.css?' in s and all(item in footer[1] for item in (
        'id="directions-address">'+address+'</span>', 'data-copy="directions-address"', 'role="status" id="directions-status"',
        'href="'+C['mapUrl']+'"','href="/privacy/"','href="/refund/"')),route+': shared footer directions, copy and policies')
  check(footer and C['inquiryUrl'] not in footer[1] and '/training/' not in footer[1],route+': removed footer shortcuts')
  check(('/assets/ferry.js?' in s)==(route=='udo-ferry/'),route+': ferry module belongs on the ferry page')
  check(s.count('class="udo-panorama"')==1 and s.count('class="udo-motion"')==1,route+': expected one local motion banner')
  nav=[a['href'] for t,a in p.tags if t=='a' and a.get('data-placement')=='category']
  check(nav==['/','/reservation/','/training/','/location/','/reviews/','/faq/'],route+': local menu mismatch')
  models=[a['href'] for t,a in p.tags if t=='a' and a.get('data-placement')=='models']
  check(not models and 'id="fleet-nav"' not in s,route+': stale vehicle menu')
  check(re.findall(r'data-placement="category"[^>]*>([^<]+)',s)==['홈','예약','교육영상','오시는길','리뷰','FAQ'],route+': local categories')
  prompts={a.get('href'):a['aria-label'] for t,a in p.tags if t=='a' and a.get('data-placement')=='category' and 'aria-label' in a}
  check(prompts=={'/reservation/':'예약, 매진 전에 미리 예약하세요!', '/training/':'교육영상, 미리 보면 더 빠른 출발!'}
        and s.count('class="nav-badge"')==2,route+': booking and lesson badges')
  check('AI 연출' not in s and '원하는 차는 미리 예약!' not in s,route+': stale label')
  check(s.count('id="rental-data"')==1 and s.count('id="basket-open"')==1 and s.count('id="rental-basket"')==1,route+': rental basket')
  check('예약 준비 중' not in s and '일정별로 신청해 주세요.' in s,route+': basket directions')
  check('id="rental-calculator"' not in s and 'data-guests=' not in s,route+': unexpected legacy calculator')
  schema=re.findall(r'<script type="application/ld\+json">(.*?)</script>',s);check(bool(schema),route+': structured data')
  for payload in schema:check(json.loads(payload).get('@context')=='https://schema.org',route+': schema JSON')
 for t,a in p.tags:
  if t=='img':check(bool(a.get('alt')) and bool(a.get('width')) and bool(a.get('height')),route+': image metadata')
  check(t!='iframe',route+': customer information must stay on site')
  links=[a[k] for k in ['href','src'] if a.get(k)]
  if a.get('srcset'):links += [v.strip().split()[0] for v in a['srcset'].split(',')]
  for href in links:
   u=urlparse(href)
   if u.scheme or u.netloc:continue
   refs+=1
   if not u.path:target=path
   else:
    check(u.path.startswith(prefix),route+': bad base path '+href)
    target=D/unquote(u.path.removeprefix(prefix))
    if u.path.endswith('/'):target=target/'index.html'
   check(target.is_file(),route+': broken local reference '+href)
   if u.fragment and target in files and 'http-equiv="refresh"' not in target.read_text():check(unquote(u.fragment) in files[target].ids,route+': missing anchor '+href)
 check('firebase-app' not in s and 'firebase-auth' not in s,route+': copied admin runtime')
check(len(titles)==len(set(titles)),'Duplicate page titles');check(len(descs)==len(set(descs)),'Duplicate page descriptions')
# Scope removed shortcuts to page content, leaving global navigation intact.
def main_links(markup):
 main=re.search(r'<main\b[^>]*>(.*?)</main>',markup,re.S)
 if not main:raise AssertionError('Missing main content')
 return {a['href'] for tag,a in Page(main[1]).tags if tag=='a' and 'href' in a}
home=(D/'index.html').read_text()
home_links=main_links(home)
for shortcut in ('/reviews/','/reservation/#driver-check','#benefits','/reservation/#return-time'):
 check(shortcut not in home_links,'Removed home shortcut: '+shortcut)
hero_links=[a for t,a in Page(re.search(r'<main\b[^>]*>(.*?)</main>',home,re.S)[1]).tags
            if t=='a' and a.get('href')=='/reservation/']
check('id="benefits"' in home and '내 날짜로 요금 보기' not in home and len(hero_links)==1 and
      'reel-book' in hero_links[0].get('class','').split() and '차량 예약하기' in home,
      'Keep coupons and just one booking CTA beside the home film')
check('/assets/home.css?' in home and 'id="vehicles"' in home,'Missing main vehicle comparison')
for stale in ('port-band','data-port-notice','data-ferry','line-pick','coast-notes'):
 check(stale not in home,'Removed homepage element: '+stale)
ferry=(D/'udo-ferry/index.html').read_text()
check(all(value in ferry for value in ('data-ferry-status','data-ferry-return','data-ferry-last','id="timetable"',
                                      '마지막 배 출항 1시간 전','tel:064-782-5670',C['ferrySource'])),
      'Dedicated ferry page must keep return times, timetable, operator and notice source')
check(home.count('data-cinema=')==2 and sum({'coast-inner','coco-reel'}<=set(a.get('class','').split()) for t,a in files[D/'index.html'].tags)==1 and 'muted playsinline' in home and home.count('<strong>20%</strong>')==3,'Missing film or partner benefit')
check('promo/coconara.mp4' not in home and '/assets/why-book-credits.txt' not in home_links,'Removed extra links below the booking film')
for layout in ('wide','tall'):
 poster=f'assets/why-book-{layout}.webp'
 check((D/poster).is_file() and f'data-{layout}-poster="/{poster}?v=' in home and
       f'https://guide.udosignature.com/promo/why-book-{layout}.mp4?v=' in home,'Booking film and poster: '+layout)
training=(D/'training/index.html').read_text()
for film_page in (training,home):
 check(film_page.count('id="cinema"')==1 and film_page.count('preload="none"')>=1,'On-demand player missing')
booking=(D/'reservation/index.html').read_text()
for key in ('booking-grid','booking-options','book-regular','book-saving','book-amount','basket-add'):
 check(f'id="{key}"' in booking, 'Missing booking item: '+key)
for field in ('name','phone','request','consent','driving'):
 check('name="'+field+'"' in booking, 'Booking form field '+field)
check('id="request-send" class="btn" type="button" disabled' in booking and '온라인 결제 없음' in booking and '이용일 90일 후' in booking, 'Explicit booking request only')
faq=(D/'faq/index.html').read_text()
check('/assets/help.js?' in faq and faq.count('<details id="faq-')>=26,'FAQ search or questions missing')
check('id="booking-copy"' not in booking and 'id="booking-reserve"' in booking,'Reservation preview button')
check('aria-controls="booking-review"' in booking and 'id="booking-review"' in booking and 'id="booking-note"' in booking, 'Reservation review dialog')
check(booking.count('href="#ride-rules"')==2 and 'id="ride-limits"' in booking and '전 차종 공통 탑승 제한' in booking, 'One accessible restrictions fallback')
booking_links=main_links(booking)
for shortcut in ('#return-time','#cancellation'):
 check(shortcut not in booking_links,'Removed reservation shortcut: '+shortcut)
check('당일 취소·미방문' in booking and '환불 제한 가능' in booking and '배 결항·매장 운행 중단' in booking and '당일도 전액 환불' in booking, 'Rental terms')
refund=(D/'refund/index.html').read_text()
for policy in (refund,booking,(D/'faq/index.html').read_text()):
 check(all(v not in policy for v in ('환불 불가','환불이 불가','환불받을 수 없어요','시에만 환불','재배정이 불가능')), 'Outdated denial of refund')
 check('당일 취소·미방문' in policy and '청약철회' in policy and '전액 환불' in policy,'Missing cancellation rights')
check('name="refundConsent" value="coco-20270101-v1" disabled' in booking and 'id="refund-deadline"' in booking, 'Prepayment policy acknowledgement')
check(all(item in refund for item in ('이용일 0시 전','3영업일','제17조','제18조','약관규제법','카카오톡 상담','네이버 톡톡 상담')), 'Cancellation methods and rules')
for stale in ('class="booking-hints"','배시간 자세히 보기','변경·환불 문의','class="stop-route"','class="return-months"','id="languages"','id="safety"','장바구니에만 담은 일정','날짜나 차종을 바꾸려면','href="#reviews"'):
 check(stale not in booking,'Removed reservation detail: '+stale)
location=(D/'location/index.html').read_text()
location_links=main_links(location)
# Store photo in the organization schema is independent of the visible travel guide.
location_main=re.search(r'<main\b[^>]*>(.*?)</main>',location,re.S).group(1)
check('#arrival' not in location_links,'Removed photo shortcut above the voyage')
check(C['mapUrl'] not in location_links,'Removed location map button')
for stale in ('id="arrival"','location-main','meet-store','data-copy="address"','매장 방문 안내',
              '/assets/port-directions.webp','/assets/store.webp','/assets/counter.webp',
              'vj-art','vj-controls','data-transport','data-replay'):
 check(stale not in location_main,'Removed location detail: '+stale)
check(all(marker in location for marker in ('id="voyage"', '/assets/voyage.js?', '/assets/voyage.css?', '하우목동항', '천진항')), 'Port voyage and walking guide')
check(re.findall(r'data-stage="(\d+)"',location)==['1','2','3','4'],'Four voyage steps')
movies=[a for t,a in Page(location_main).tags if t=='video']
check(len(movies)==1 and re.fullmatch(r'/assets/harbor\.mp4\?v=[a-f0-9]{12}',movies[0].get('src','')) and
      {'muted','playsinline','loop'}<=movies[0].keys() and 'controls' not in movies[0], 'Inline silent voyage loop')
voyage_css=(D/'assets/voyage.css').read_text()
for stage in range(1,5):
 still=f'harbor-{stage}.jpg'
 check(still in voyage_css and (D/'assets'/still).is_file(),'Missing static voyage step '+still)
check('id="guide-sections"' not in ''.join(f.read_text() for f in D.rglob('*.html')), 'Stale guidance subnav')
for model in ('fami-pink','open-pink','pink-coco-journey'):
 check(f'src="/assets/{model}.webp"' in training and f'src="/assets/{model}.webp"' in booking,'Matching illustrated riders')
 check((D/'assets'/(model+'.webp')).is_file(), 'Missing selectable car artwork '+model)
for fragment in ('ride-rules','cancellation'):
 check(f'id="{fragment}"' in booking,'Missing reservation section '+fragment)
check('booking-limit' in booking and 'data-ferry' not in booking and 'id="return-time"' not in booking,
      'Reservation must keep vehicle limits without the ferry deadline panel')
check('id="help-answer"' in faq and faq.count('<details id="faq-')>=44,'Question popup and TalkTalk answers')
for model in ('fami','open','coco'):
 check(f'id="lesson-{model}"' in training and f'guide.udosignature.com/training/{model}.mp4?' in training, 'Missing lesson: '+model)
 for file in (f'drive-{model}.mp4',f'drive-{model}.webp',f'lesson-{model}.webp'):
  asset=D/'assets'/file
  check(asset.is_file() and 0 < asset.stat().st_size < 750000,'Missing or oversized vehicle media: '+file)
for pattern in ('barcode_*','coupon-*','share-partners*'):
 check(not list((D/'assets').glob(pattern)),'Unexpected promotion asset: '+pattern)
check(len(files)==len(meta),'Unexpected stale HTML files')
sm=[n.text for n in ET.parse(D/'sitemap.xml').findall('.//{*}loc')];expected=[BASE+r for r,m in meta.items() if not (m.get('noindex') or m.get('redirect') or C.get('private'))];check(sm==expected,'Sitemap exact routes')
if C.get('private'):
 check(not (D/'CNAME').exists(),'Private preview has CNAME');check('Disallow: /' in (D/'robots.txt').read_text(),'Private robots');check(not (R/'.github').exists(),'Private preview has deployment workflow')
else:check((D/'CNAME').read_text().strip()==urlparse(BASE).hostname,'Wrong deployment domain')
check(not (R/'.openai').exists(),'Unexpected Sites hosting configuration')
for f in (D/'assets').glob('*.js'):
 if f.name=='visitor-count.js':
  text=f.read_text();check('/brandVisitsV1/' in text and '/visitors/' not in text and '/ferryStatus' not in text,'Visitor write isolation')
  check('if-match' in text and 'host === HOSTS[site]' in text,'Visitor concurrency and host checks')
  continue
 music=f.read_text()
 if f.name in ('basket.js','rental.js'):
  check(not re.search(r'fetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|[.]submit\s*\(|requestSubmit',music),f.name+': estimates and basket must stay on-device')
 if f.name=='island-family.js':
  for choice in ("window.localStorage.setItem('udo:music:v1', enabled ? 'on' : 'off')",
                 "window.sessionStorage.setItem('udo:music-position:v1', String(audio.currentTime))"):
   check(music.count(choice)==1,'Only the music switch and tab playback time may persist')
   music=music.replace(choice,'')
  check(not re.search(r'fetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|\.setItem\s*\(', music), 'Unexpected music storage or network write')
 for token in ['firebase.initializeApp','firebase.database','firebase.auth','.setItem(','method:\'POST\'','method:\'PUT\'','method:\'PATCH\'','method:\'DELETE\'']:
  if token=='.setItem(' and f.name=='basket.js':
   text=f.read_text()
   check("const storageKey = 'coconara:plans:v1'" in text and text.count(token)==1 and 'window.localStorage.setItem(storageKey,JSON.stringify(rows))' in text,'Local reservation basket only')
   check(not re.search(r'fetch\(|XMLHttpRequest|sendBeacon|WebSocket', text),'No basket network writes')
   continue
  if token=="method:'POST'" and f.name=='booking.js':
   check(music.count(token)==3 and music.count("await fetch(")==5 and
         "https://account.udosignature.com/api/booking-profile" in music and
         "profileButton.onclick = async" in music and "JSON.stringify({consent:true})" in music and
         "https://account.udosignature.com/api/checkout" in music and "JSON.stringify({request:payload.token})" in music and
         all(item in music for item in ("https://ops.udosignature.com/desk/", "endpoint+'day-modes'", "endpoint+'availability?day='", "endpoint+'booking'", "credentials:'omit'", "send.onclick = async", "window.crypto.randomUUID()", "JSON.stringify(payload)")),
         'Only day lookup, opt-in profile load and explicit booking request')
   check(not re.search(r'localStorage|sessionStorage|sendBeacon|WebSocket|XMLHttpRequest|requestSubmit|\.submit\s*\(',music),'No booking persistence or other submissions')
   continue
  if token=="method:'POST'" and f.name=='guest-booking.js':
   check(music.count(token)==1 and music.count('await fetch(')==1 and
         all(item in music for item in ("https://ops.udosignature.com/desk/guest-booking", "credentials:'omit'", "referrerPolicy:'no-referrer'", "JSON.stringify({ref,phone,action})", "submit('lookup')", "submit('request')")),
         'Only explicit guest lookup and cancellation requests')
   check(not re.search(r'localStorage|sessionStorage|sendBeacon|WebSocket|XMLHttpRequest|requestSubmit|\.submit\s*\(|innerHTML|location[.]|history[.]',music),'No guest data persistence or other submissions')
   continue
  if token=="method:'POST'" and f.name=='reviews.js':
   check(music.count(token)==1 and "https://feedback.udosignature.com/reviews" in music and "await request(endpoint, {" in music and "JSON.stringify(input)" in music,'Review submissions only')
   continue
  check(token not in music,'Unapproved writes in '+f.name)
if (R/'assets/ferry.js').exists():check("method:'GET'" in (R/'assets/ferry.js').read_text(),'Ferry must remain read-only')
report=dict(site=C.get('project'),pages=len(files),indexed=len(sm),localReferences=refs,publicBytes=sum(f.stat().st_size for f in D.rglob('*') if f.is_file()),errors=errors)
import runpy,subprocess
check(subprocess.run(["node",str(R/"scripts/check-visitors.cjs")],cwd=R).returncode==0,"Visitor counter tests")
check(subprocess.run(["node",str(R/"scripts/check-rentals.cjs")],cwd=R).returncode==0,"Rental quote tests")
runpy.run_path(str(R/'scripts/check-seo.py'))
print(json.dumps(report,ensure_ascii=False,indent=2));raise SystemExit(bool(errors))
