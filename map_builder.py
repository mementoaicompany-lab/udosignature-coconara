"""Render a crawlable map from the supplied OSM geometry and place references."""
from pathlib import Path
from html import escape
import json,math
ROOT=Path(__file__).resolve().parent

def render_map(prefix):
 d=json.loads((ROOT/'content/map.json').read_text())
 points=[]
 def collect(x):
  if isinstance(x[0],(int,float)):points.append(x)
  else:
   for child in x:collect(child)
 for f in d['land']['features']:collect(f['geometry']['coordinates'])
 lon0=min(x[0] for x in points);lon1=max(x[0] for x in points);lat0=min(x[1] for x in points);lat1=max(x[1] for x in points)
 cos=math.cos(math.radians((lat0+lat1)/2));scale=min(620/((lon1-lon0)*cos),540/(lat1-lat0));sx=scale*cos;sy=scale
 ox=(700-(lon1-lon0)*sx)/2;oy=(620-(lat1-lat0)*sy)/2
 def xy(p):return ((p[0]-lon0)*sx+ox,(lat1-p[1])*sy+oy)
 def line(coords,close=False):return 'M'+'L'.join(f'{xy(p)[0]:.2f},{xy(p)[1]:.2f}' for p in coords)+('Z' if close else '')
 def geom(g):
  t=g['type'];c=g['coordinates']
  if t=='Polygon':return ''.join(line(r,True) for r in c)
  if t=='MultiPolygon':return ''.join(line(r,True) for poly in c for r in poly)
  if t=='LineString':return line(c)
  if t=='MultiLineString':return ''.join(line(r) for r in c)
  return ''
 paths=''.join(f'<path class="map-land" d="{geom(f["geometry"])}"/>' for f in d['land']['features'])
 paths+=''.join(f'<path class="map-road" d="{geom(f["geometry"])}"/>' for f in d['roads']['features'])
 paths+=f'<path class="map-route" d="{geom(d["route"])}"/>'
 pins='';tabs='';cards=''
 for i,p in enumerate(d['places'],1):
  x,y=xy([p['lon'],p['lat']]);key='spot-'+p['id'];name=escape(p['name'])
  label=escape(p['mapLabel'])
  spoken=label+' · '+name if name!=label and not name.startswith(label+'·') and not name.startswith(label+' ') else name
  side=-1 if p['id'] in {'coconara','hagosudong','seobin'} else 1
  anchor='end' if side<0 else 'start'
  pins+=f'''<a href="#{key}" data-spot="{key}" aria-label="{i} {spoken} 안내 보기" transform="translate({x:.2f} {y:.2f})">
    <circle r="42" fill="transparent"/><circle class="map-pin" r="31"/>
    <text class="map-number" y="11" text-anchor="middle">{i}</text>
    <text class="map-label" x="{side*41}" y="10" text-anchor="{anchor}">{label}</text>
  </a>'''
  tabs+=f'<a href="#{key}" data-spot="{key}"><span>{i:02}</span> {name}</a>'
  cards+=f'''<article id="{key}" data-spot-card>
    <img src="{prefix}assets/{p["image"]}" alt="{escape(p["alt"])}" loading="lazy" width="{p["width"]}" height="{p["height"]}">
    <div><h2 tabindex="-1"><span>{i:02}</span> {name}</h2><p>{escape(p["description"])}</p></div>
  </article>'''
 return f'''<section class="wrap udo-map" id="map" aria-label="우도 여행 지도">
  <div data-travel-map class="travel-map-layout">
    <div class="map-panel">
      <svg viewBox="0 0 700 620" role="group" aria-label="우도 해안도로와 주요 여행지 지도" aria-describedby="map-desc" data-lon0="{lon0}" data-lat1="{lat1}" data-scale-x="{sx}" data-scale-y="{sy}" data-offset-x="{ox}" data-offset-y="{oy}">
        <desc id="map-desc">하우목동항 코코나라에서 출발해 해안도로를 따라 여행지를 둘러보는 참고 지도입니다.</desc>
        {paths}{pins}<text x="35" y="49" class="map-north" aria-hidden="true">N ↑</text>
      </svg>
      <div class="map-tools">
        <button class="btn secondary" data-location hidden>내 위치 표시</button>
        <span data-location-message role="status">내 기기에서만 표시하며 위치를 저장하지 않습니다.</span>
      </div>
      <p class="credits">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap 기여자</a> · {d['sourceDate']} 자료</p>
    </div>
    <div class="map-content">
      <div class="spot-cards">{cards}</div>
      <nav class="spot-tabs" aria-label="지도 장소 선택">{tabs}</nav>
    </div>
  </div>
  <p class="fine">위치 참고용 지도입니다. 운전 중에는 화면을 보지 마세요. 코코나라 차량은 매장에서 안내한 해안도로에서만 운행해 주세요.</p>
 </section>'''
