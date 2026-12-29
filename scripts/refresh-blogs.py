"""수동으로 최신 네이버 블로그 검색 한 페이지를 확인합니다.

python3 scripts/refresh-blogs.py --fixture /path/to/blog    # 저장된 자료만, 쓰기 금지
python3 scripts/refresh-blogs.py                           # 공개 검색, 미리보기
python3 scripts/refresh-blogs.py --write                   # 두 매장 검증 후 새 글만 병합
"""
import argparse
import datetime as dt
import html
import json
from pathlib import Path
import re
import time
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
STORES = {
    'coco': ('코코나라', r'스쿠터|전기차|바이크|오픈카|렌트|대여', 'search.html'),
    'cafe': ('달콤아재', r'아이스크림|디저트|후식|라떼|카페', 'navsearch.html'),
}
SLUG = r'[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,60}/[0-9]{8,14}'
KST = dt.timezone(dt.timedelta(hours=9))


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def download(url):
    time.sleep(2)
    req = urllib.request.Request(url, headers={'Accept-Language': 'ko-KR', 'User-Agent': 'UdoSignature/1.0'})
    with urllib.request.build_opener(NoRedirect).open(req, timeout=15) as response:
        if response.status != 200 or response.headers.get_content_type() != 'text/html':
            raise ValueError('검색 또는 발행 시각을 확인할 수 없습니다.')
        data = response.read(5_000_001)
        if len(data) > 5_000_000:
            raise ValueError('응답 크기를 확인해 주세요.')
        return data.decode('utf-8')


def clean(value):
    return ' '.join(html.unescape(re.sub(r'</?(?:b|mark)>', '', value)).split())


def candidates(source, brand, topic):
    if (not re.search(r'<title>\s*우도\s+' + brand + r'\s*:\s*네이버 검색\s*</title>', source)
            or re.search(r'비정상적인 (?:접근|요청)|접근이 제한|자동입력 방지', source)):
        raise ValueError('검색 제한 또는 예상과 다른 페이지입니다.')
    found = False
    for marker in re.finditer(r'"data":\{"state":\{"items":\[', source):
        items, _ = json.JSONDecoder().raw_decode(source, marker.end() - 1)
        for item in items:
            match = re.fullmatch(r'https://(?:m\.)?blog\.naver\.com/(' + SLUG + ')', item.get('titleHref', ''))
            if not match:
                continue
            found = True
            title = clean(item['title'])
            if not (brand in title and '우도' in title and re.search(topic, title)):
                continue
            if re.search(r'쇼핑|판매|파트너스|공동구매|특가|공구|체험단 모집|광고|\.{3,}$|…$', title):
                continue
            profile = item['sourceProfile']
            author = clean(profile['title'])
            if author and not re.search(r'[<>]', title + author):
                yield match[1], title, author, profile['createdDate']
    if not found:
        raise ValueError('공개 블로그 검색 결과가 없습니다. 접근 제한 또는 구조 변경을 확인해 주세요.')


def published(slug, label, times):
    if not label:
        raise ValueError('발행일을 찾지 못했습니다. ' + slug)
    if re.fullmatch(r'\d{4}\.\s*\d{1,2}\.\s*\d{1,2}\.?', label):
        day = dt.datetime.strptime(label.replace(' ', '').rstrip('.'), '%Y.%m.%d').date()
    elif times is not None:
        day = dt.datetime.fromisoformat(times['https://blog.naver.com/' + slug]).date()
    else:
        page = download('https://m.blog.naver.com/' + slug)
        stamps = set(re.findall(r'(?:addDate=|postWriteDate\s*=\s*)["\x27]?(\d{13})(?!\d)', page))
        if len(stamps) != 1:
            raise ValueError('정확한 발행 시각을 확인하지 못했습니다. ' + slug)
        day = dt.datetime.fromtimestamp(int(stamps.pop()) / 1000, KST).date()
    if day > dt.datetime.now(KST).date():
        raise ValueError('미래 날짜입니다. ' + slug)
    return day.isoformat()


def merge(previous, source, brand, topic, times):
    posts = {}
    for row in previous:
        slug, title, author, day = row
        if not re.fullmatch(SLUG, slug) or not title or not author or dt.date.fromisoformat(day).isoformat() != day:
            raise ValueError('기존 목록의 형식을 확인해 주세요.')
        posts.setdefault(slug.lower(), row)
    for slug, title, author, label in candidates(source, brand, topic):
        if slug.lower() not in posts:
            posts[slug.lower()] = [slug, title, author, published(slug, label, times)]
    return sorted(posts.values(), key=lambda row: row[3], reverse=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--fixture', type=Path)
    mode.add_argument('--write', action='store_true')
    args = parser.parse_args()
    times = json.loads((args.fixture / 'times.json').read_text()) if args.fixture else None
    changes = {}
    for store, (brand, topic, fixture) in STORES.items():
        target = ROOT / store / 'assets/blog-posts.json'
        previous = json.loads(target.read_text(encoding='utf-8'))
        if not isinstance(previous, list):
            raise ValueError('기존 목록의 형식을 확인해 주세요.')
        query = urllib.parse.urlencode({'where': 'blog', 'query': '우도 ' + brand, 'nso': 'so:dd,p:all,', 'start': 1})
        source = (args.fixture / fixture).read_text() if args.fixture else download('https://search.naver.com/search.naver?' + query)
        rows = merge(previous, source, brand, topic, times)
        print(brand, len(previous), '→', len(rows), '건', '저장 예정' if args.write else '미리보기')
        if rows != previous:
            changes[target] = rows
    if args.write:
        for target, rows in changes.items():
            tmp = target.with_suffix('.json.tmp')
            with tmp.open('x', encoding='utf-8') as out:
                data = (json.dumps(row, ensure_ascii=False, separators=(',', ':')) for row in rows)
                out.write('[\n' + ',\n'.join(data) + '\n]\n')
            tmp.replace(target)


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
        raise SystemExit(f'갱신 중단 · {error}')
