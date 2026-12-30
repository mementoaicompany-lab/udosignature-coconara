"""Check public verification, linked data consistency and crawlable editorial content."""
from pathlib import Path
from html.parser import HTMLParser
from html import unescape
import json,re
R=Path(__file__).resolve().parents[1];C=json.loads((R/'site.config.json').read_text())
P=json.loads((R/('seo.pages.json' if (R/'seo.pages.json').exists() else 'pages.json')).read_text())
E=json.loads((R/'seo.content.json').read_text());count=0
class Text(HTMLParser):
 def __init__(self,s):super().__init__();self.parts=[];self.guides=[];self.skip=0;self.feed(s)
 def handle_starttag(self,t,a):
  if t=='link':
   a=dict(a)
   if 'alternate' in a.get('rel','').split() and a.get('type')=='application/json':
    self.guides.append(a.get('href'))
  if t in ['script','style']:self.skip+=1
 def handle_endtag(self,t):
  if t in ['script','style']:self.skip-=1
 def handle_data(self,d):
  if not self.skip:self.parts.append(d)
assert (R/'docs/favicon.ico').read_bytes().startswith(b'\x00\x00\x01\x00'), 'Missing ICO fallback'
for route,p in P.items():
 if p.get('redirect'):continue
 f=R/'docs'/route if route.endswith('.html') else R/'docs'/route/'index.html'
 s=f.read_text();page=Text(s);visible=' '.join(page.parts)
 assert f'name="google-site-verification" content="{C["googleVerification"]}"' in s,route+' Google proof'
 assert f'name="naver-site-verification" content="{C["naverVerification"]}"' in s,route+' Naver proof'
 g=json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>',s)[1])['@graph']
 web=next(x for x in g if x['@type']=='WebPage');assert web['url']==C['baseUrl']+route
 if not p.get('noindex'):
  assert web['dateModified']==p['updatedAt'],route+' keep revision dates in structured metadata'
  assert page.guides==['/guide.json'],route+' one public guide for agents'
  owner=next(x for x in g if x.get('@id')==web['publisher']['@id'])
  assert owner['address']['postalCode']=='63365' and '63365' in visible,route+' postal code'
  assert owner['telephone'] in visible and owner['name'] in visible,route+' publisher identity'
  regular=[v['regular'] for v in C['pricing']['vehicles'].values()]
  assert owner['priceRange']==f'₩{min(regular):,}–₩{max(regular):,}',route+' rental price range'
 assert web['name']==p['title'] and web['description']==p['description'],route+' snippet/schema drift'
 preview=web['primaryImageOfPage']
 assert preview['url'].startswith(C['baseUrl']+'assets/share-')
 image=R/'docs'/preview['url'].removeprefix(C['baseUrl'])
 assert image.read_bytes()[:3] == bytes.fromhex('ffd8ff')
 assert (preview['width'],preview['height'])==(1280,720)
 for name,value in [('og:image',preview['url']),('og:image:alt',preview['caption']),('og:image:type','image/jpeg'),('og:image:width','1280'),('og:image:height','720')]:
  assert s.count(f'property="{name}" content="{value}"')==1,(route,name)
 assert f'name="twitter:image" content="{preview["url"]}"' in s
 assert 'CocoTitle-Regular.woff2' in s and 'BlackHanSans-Regular.woff2' not in s
 for q,a in E.get(route,{}).get('faq',[]):assert q in visible and a in visible,route+' hidden FAQ'
 for x in g:
  if x['@type']=='FAQPage':
   for q in x['mainEntity']:assert q['name'] in visible and q['acceptedAnswer']['text'] in visible,route+' FAQ drift'
 if C.get('theme') in ['peanut','cafe']:
  assert not any(x['@type'] in ['LocalBusiness','Product','Store','CafeOrCoffeeShop'] for x in g),'Unopened shop claims'
 assert 'name="keywords"' not in s,'Do not substitute keyword stuffing for useful content'
 count+=1
key=C['indexNowKey'];assert (R/'docs'/(key+'.txt')).read_text()==key
assert 'Sitemap: '+C['baseUrl']+'sitemap.xml' in (R/'docs/robots.txt').read_text()
print(f'SEO verification: {count} pages, visible FAQ parity, canonical graph, 2 search verification tags, IndexNow proof OK')

# Parse the exact discovery payload, including its file terminator, before publishing.
guide=json.loads((R/'docs/guide.json').read_text())
assert guide['url']==C['baseUrl'] and guide['language']=='ko'
assert 'partners' not in guide and 'ferry' not in guide
assert guide['pickupAndReturn']==C['baseUrl']+'location/#voyage'
assert guide['returnDeadline']==C['baseUrl']+'reservation/#return-deadline'
assert guide['map']==C['mapUrl'] and guide['store']['address']==C['business']['address']
assert guide['pages']=={p['label']:C['baseUrl']+r for r,p in P.items() if not p.get('noindex')}
assert guide['booking']['enabled'] is True and not guide['booking']['instantConfirmation'] and not guide['booking']['onlinePayment'] and guide['booking']['status']=='request_on_site'
assert 'product' not in guide['booking'] and '매장 확인 후 확정' in guide['booking']['notice']
assert guide['booking']['url']==C['baseUrl']+'reservation/'
assert all(item['url']==C['baseUrl']+'training/#lesson-'+item['model'] for item in guide['training'])
for route,p in P.items():
 if p.get('redirect'):continue
 page=(R/'docs'/route if route.endswith('.html') else R/'docs'/route/'index.html').read_text()
 assert page.count('id="booking-grid"')==int(route=='reservation/')
 assert '예약 준비 중' not in page and 'id="rental-preview"' not in page

# Check that different customer questions no longer share one preview.
previews=set()
for route,meta in P.items():
 if meta.get('noindex') or meta.get('redirect'):continue
 source=(R/'docs'/route/'index.html').read_text()
 link=re.findall(r'<meta property="og:image" content="([^"]+)">',source)
 assert len(link)==1 and link[0] not in previews,route+' needs its own preview'
 previews.add(link[0])
 filename=R/'docs'/link[0].removeprefix(C['baseUrl'])
 assert filename.stat().st_size>5000 and filename.suffix in {'.webp','.jpg'}
 mime='image/webp' if filename.suffix=='.webp' else 'image/jpeg'
 assert f'property="og:image:type" content="{mime}"' in source
 assert f'name="twitter:image" content="{link[0]}"' in source

# Search visitors may land directly on a vehicle page.
homepage=(R/'docs/index.html').read_text()
assert P['']['title'].startswith('우도 코코나라 공식 홈페이지')
graph=json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>',homepage)[1])['@graph']
film=next(item for item in graph if item['@type']=='VideoObject')
assert film['duration']=='PT39S' and film['contentUrl'] in homepage.split('<body',1)[1]
assert (R/'docs'/film['thumbnailUrl'].removeprefix(C['baseUrl'])).is_file()
assert 'id="return-deadline"' in (R/'docs/reservation/index.html').read_text()
for route,model in (('udo-scooter/', 'coco'), ('udo-electric-car/', 'fami')):
 html=(R/'docs'/route/'index.html').read_text()
 assert not re.search('<a href="/"[^>]*aria-current="page"',html)
 trail=re.search(r'<nav class="wrap vehicle-path".*?</nav>',html,re.S)[0]
 assert 'href="/"' in trail and 'href="/#vehicles"' in trail and 'aria-current="page"' in trail
 assert f'href="/reservation/?model={model}"' in html
 assert f'<link rel="canonical" href="{C["baseUrl"]+route}">' in html
assert 'href="/reservation/?model=open"' in (R/'docs/udo-electric-car/index.html').read_text()
assert C['pricing']['discountEnd'] in (R/'docs/udo-scooter/index.html').read_text()
