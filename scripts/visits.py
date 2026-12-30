#!/usr/bin/env python3
"""가 볼 만한 곳의 좌표를 Wikidata(CC0)에서 찾아 scripts/data/visits.tsv 에 둔다. 날마다 도는 작업은 이 표만 읽는다.

사용(달마다 또는 손으로): python3 scripts/fetch.py answers --only visit && python3 scripts/visits.py
  --all   이미 표에 있는 이름도 다시 찾는다. 사람이 고친 줄이 지워지므로 보통은 쓰지 않는다
표에 없는 새 이름만 찾는다. 넣을지는 Wikidata 의 종류(P31, 그 위 갈래 P279)로 정하고, 새 줄은 사람이 읽어 본다.
Wikidata 에는 장소 이름만 보낸다.
"""
import argparse, collections, json, math, os, re, sys, time, urllib.parse, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch as F
import match as M

TABLE = os.path.join(M.DATA, 'visits.tsv')
HEAD = ['name', 'use', 'why', 'label', 'qid', 'lat', 'lng', 'sido', 'sgg', 'addr', 'types']

# 걸어서 둘러볼 수 있는 곳
GOOD = {'Q33506': '박물관', 'Q1007870': '미술관', 'Q207694': '미술관', 'Q16560': '궁궐', 'Q5393308': '절', 'Q44539': '사원', 'Q381885': '무덤', 'Q37654': '시장',
        'Q330284': '시장', 'Q22698': '공원', 'Q2281788': '아쿠아리움', 'Q194195': '놀이공원', 'Q43501': '동물원', 'Q167346': '식물원', 'Q11315': '쇼핑몰',
        'Q31374404': '쇼핑센터', 'Q216107': '백화점', 'Q1440300': '전망대', 'Q12518': '탑', 'Q839954': '유적', 'Q1081138': '사적', 'Q57831': '요새', 'Q82117': '성문',
        'Q174782': '광장', 'Q1107656': '정원', 'Q24354': '극장', 'Q7075': '도서관', 'Q12280': '다리', 'Q4989906': '기념물', 'Q62832': '천문대', 'Q39715': '등대',
        'Q11303': '고층 건물', 'Q210272': '문화유산', 'Q358': '사적지', 'Q3950': '저택', 'Q41176': '건물', 'Q570116': '관광 명소', 'Q18674739': '행사장', 'Q1329623': '문화시설'}
# 넓은 땅, 동네, 자연물, 행사, 회사
BAD = {'Q56061': '행정 구역', 'Q486972': '마을 · 동네', 'Q123705': '동네', 'Q8502': '산', 'Q46831': '산맥', 'Q46169': '국립공원', 'Q23442': '섬', 'Q40080': '해변',
       'Q23397': '호수', 'Q4022': '강', 'Q34442': '길', 'Q79007': '거리', 'Q1656682': '행사', 'Q464980': '전시', 'Q783794': '회사', 'Q4830453': '기업', 'Q11424': '영화',
       'Q55488': '철도역', 'Q928830': '지하철역', 'Q170980': '사람', 'Q5': '사람', 'Q3914': '학교', 'Q27686': '호텔', 'Q473972': '보호 구역'}
STRONG = {'Q33506', 'Q1007870', 'Q207694', 'Q16560', 'Q5393308', 'Q44539', 'Q381885', 'Q37654', 'Q330284', 'Q22698', 'Q2281788', 'Q194195', 'Q43501', 'Q167346',
          'Q11315', 'Q31374404', 'Q216107', 'Q1440300', 'Q57831', 'Q39715', 'Q62832', 'Q174782', 'Q1329623'}
HARD = {'Q46169', 'Q56061'}  # 공원 갈래이기도 하지만 걸어서 둘러볼 크기가 아니다

# 사람이 정한 것. 값: (Wikidata 번호, 까닭) 또는 (None, 뺀 까닭). '안' 으로 끝나면 큰 건물 안의 다른 곳이라 따로 센다
HAND = {
    # 종류로는 동네 · 섬 · 연못 · 기관이지만 둘러보는 곳
    '북촌 한옥마을': ('Q490981', '한옥마을'), '전주 한옥마을': ('Q11269655', '한옥마을'), '감천문화마을': ('Q18641306', '마을 전체가 볼거리'),
    '세빛섬': ('Q7451660', '한강 위 건물'), '송도 센트럴파크': ('Q7561251', '공원'), '남한산성': ('Q562529', '산성'), '동궁과 월지': ('Q496454', '궁궐 터'),
    '광명동굴': ('Q39060665', '동굴 관광지'), '국립항공박물관': ('Q109459690', '박물관'), '국립생태원': ('Q16094640', '전시관'),
    # Wikidata 이름이 다르거나 한국어 이름이 없는 곳
    '용두산공원 부산타워': ('Q490777', '전망대'), '타임스퀘어 영등포': ('Q6502131', '쇼핑몰'), '삼성화재 모빌리티뮤지엄': ('Q16097644', '박물관'),
    '현대프리미엄아울렛 김포': ('Q137569877', '쇼핑몰'), '국립세계문자박물관': ('Q127273742', '박물관'), '한국은행 화폐박물관': ('Q128325', '박물관'),
    '낙산공원': ('Q124669743', '공원'), '아쿠아플라넷 제주': ('Q107008851', '아쿠아리움'),
    # 같은 곳의 다른 이름
    '코엑스 (쇼핑몰)': ('코엑스몰', '쇼핑몰'), '스타필드 코엑스몰': ('코엑스몰', '쇼핑몰'), '롯데월드타워&몰': ('롯데월드타워', '고층 건물'),
    '국립현대미술관': ('국립현대미술관 서울', '미술관'), '창덕궁 후원': ('창덕궁', '궁궐'),
    # 큰 곳 안에 있는 곳: 바깥 건물의 점을 쓴다
    '롯데월드 아쿠아리움': ('롯데월드몰', '롯데월드몰 안'), '서울스카이 전망대': ('롯데월드타워', '롯데월드타워 안'), '롯데뮤지엄': ('롯데월드타워', '롯데월드타워 안'),
    '별마당 도서관 (Starfield Library)': ('코엑스몰', '코엑스몰 안'), '예술의전당 한가람미술관': ('Q490606', '예술의전당 안'), '예술의전당 서울서예박물관': ('Q490606', '예술의전당 안'),
    '국립현대미술관 덕수궁관': ('Q482631', '덕수궁 안'), '세종문화회관 미술관': ('세종문화회관', '세종문화회관 안'),
    # 종류는 맞지만 점 하나로 말할 수 없거나 둘러볼 곳이 아닌 것
    '가야고분군': (None, '여러 도시에 흩어진 유산'), '고인돌 유적 (유네스코 세계유산)': (None, '여러 도시에 흩어진 유산'), '조선왕릉': (None, '여러 도시에 흩어진 유산'),
    '제주 화산섬과 용암동굴': (None, '섬 전체에 흩어진 유산'), '경주 역사유적지구': (None, '도시에 넓게 흩어진 유산'), '한강 공원': (None, '강을 따라 40km'),
    '동대문': (None, '답은 성문이 아니라 상권을 말함'), '광안대교': (None, '차로 건너는 다리'), '벡스코': (None, '행사장'), '디큐브시티': (None, '백화점이 문을 닫았을 수 있음'),
    '엑스포과학공원': (None, '다시 개발된 땅이라 지금 모습을 알 수 없음'),
}
REGION = re.compile(r'^(?:서울|부산|대구|인천|광주|대전|울산|세종|제주|경기|강원|충북|충남|전북|전남|경북|경남|[가-힣]{2,3}(?=\s))\s*')


def variants(name):
    """앞의 것일수록 원래 이름에 가깝다."""
    out = []
    plain = re.sub(r'\s*[\(（].*?[\)）]', '', name).strip()
    inner = re.findall(r'[\(（](.*?)[\)）]', name)
    for n in [name, plain, *inner]:
        tail = REGION.sub('', n, count=1).strip()
        for v in (n, n.replace(' ', ''), tail, tail.replace(' ', ''), '국립' + n, re.sub(r'(본관|본점|리조트)$', '', n).strip()):
            if len(v) > 1 and v not in out:
                out.append(v)
    # '강릉 중앙시장' → '중앙시장' 처럼 지역을 떼면 너무 흔한 이름은 묻지 않는다
    return [v for v in out if v not in {'중앙시장', '시장', '박물관', '미술관', '동물원', '아쿠아리움', '공원', '타워', '케이블카', '해수욕장'} and '"' not in v and '\\' not in v]


def sparql(query):
    req = urllib.request.Request('https://query.wikidata.org/sparql', data=urllib.parse.urlencode({'query': query, 'format': 'json'}).encode(),
                                 headers={'User-Agent': 'place-coordinates-check/0.2', 'Accept': 'application/sparql-results+json'})
    for n in range(4):
        try:
            with urllib.request.urlopen(req, timeout=70) as r:
                rows = json.load(r)['results']['bindings']
            time.sleep(1)
            return [{k: v['value'].rsplit('/entity/', 1)[-1] for k, v in b.items()} for b in rows]
        except Exception as e:
            if n == 3:
                sys.exit(f'Wikidata 응답 실패: {type(e).__name__}')
            time.sleep(10 * (n + 1))


def lookup(words):
    """이름 → {번호: (위도, 경도, 대표 이름)}, 번호 → 종류 이름, 번호 → 갈래"""
    found, words = collections.defaultdict(dict), sorted(words)
    for i in range(0, len(words), 200):
        v = ' '.join(f'"{w}"@ko' for w in words[i:i + 200])
        for b in sparql('SELECT ?w ?i ?lat ?lng ?l WHERE { VALUES ?w {%s} ?i rdfs:label|skos:altLabel ?w; p:P625/psv:P625 ?c; wdt:P17 wd:Q884. '
                        '?c wikibase:geoLatitude ?lat; wikibase:geoLongitude ?lng. OPTIONAL { ?i rdfs:label ?l. FILTER(lang(?l)="ko") } }' % v):
            found[b['w']][b['i']] = (float(b['lat']), float(b['lng']), b.get('l', b['w']))
    ids = sorted({i for c in found.values() for i in c})
    types, up = collections.defaultdict(set), collections.defaultdict(set)
    for i in range(0, len(ids), 150):
        v = ' '.join('wd:' + q for q in ids[i:i + 150])
        for b in sparql('SELECT ?i ?t ?l WHERE { VALUES ?i {%s} ?i wdt:P31 ?t. OPTIONAL { ?t rdfs:label ?k. FILTER(lang(?k)="ko") } OPTIONAL { ?t rdfs:label ?e. FILTER(lang(?e)="en") } BIND(COALESCE(?k,?e) AS ?l) }' % v):
            types[b['i']].add(b.get('l', b['t']))
        c = ' '.join('wd:' + q for q in {**GOOD, **BAD})
        for b in sparql('SELECT DISTINCT ?i ?c WHERE { VALUES ?i {%s} VALUES ?c {%s} ?i wdt:P31/wdt:P279* ?c }' % (v, c)):
            up[b['i']].add(b['c'])
    return found, types, up


def by_id(ids):
    v = ' '.join('wd:' + i for i in sorted(ids))
    return {b['i']: (float(b['lat']), float(b['lng']), b.get('l', '')) for b in sparql(
        'SELECT ?i ?lat ?lng ?l WHERE { VALUES ?i {%s} ?i p:P625/psv:P625 ?c. ?c wikibase:geoLatitude ?lat; wikibase:geoLongitude ?lng. OPTIONAL { ?i rdfs:label ?l. FILTER(lang(?l)="ko") } }' % v)}


def km(a, b):
    return math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 111.3 * math.cos(math.radians(a[0])))


def judge(up):
    """(넣는가, 까닭)"""
    if up & HARD:
        return False, BAD[sorted(up & HARD)[0]]
    strong, bad = up & STRONG, up & set(BAD)
    if bad and not strong:
        return False, BAD[sorted(bad)[0]]
    if strong or up & set(GOOD):
        return True, GOOD[sorted(strong or up & set(GOOD))[0]]
    return False, '둘러볼 곳인지 알 수 없는 종류'


def find(name, found, up):
    """(번호, 위도, 경도, 대표 이름, 넣는가, 까닭). 후보가 1km 넘게 떨어져 있으면 고르지 않는다."""
    why = 'Wikidata 에 없음'
    for w in variants(name):
        c = {i: v for i, v in found.get(w, {}).items() if judge(up[i])[0]}
        if not c:
            if found.get(w):
                why = judge(up[sorted(found[w])[0]])[1]
            continue
        p = list(c.values())
        if any(km(a, b) > 1 for a in p for b in p):
            why = '같은 이름이 여러 곳'
            continue
        i = sorted(c, key=lambda i: (c[i][2] != w, int(i[1:])))[0]
        return (i, *c[i], True, judge(up[i])[1])
    return None, 0, 0, '', False, why


class Where:
    """가까운 가게들의 주소로 시도 · 시군구 · 동을 안다."""

    def __init__(self, shops):
        self.grid = collections.defaultdict(list)
        for s in shops:
            self.grid[(int(s.lat * 50), int(s.lng * 50))].append(s)

    def __call__(self, lat, lng):
        a, b = int(lat * 50), int(lng * 50)
        near = sorted(((km((lat, lng), (s.lat, s.lng)), s) for i in range(-2, 3) for j in range(-2, 3) for s in self.grid.get((a + i, b + j), ())), key=lambda x: x[0])[:7]
        if not near:
            return '', '', ''
        (sido, sgg), _ = collections.Counter((s.sido, s.sgg) for _, s in near).most_common(1)[0]
        dong = collections.Counter(s.bdong for _, s in near if s.sgg == sgg).most_common(1)[0][0]
        return sido, sgg, ' '.join(dict.fromkeys(f'{sido} {sgg} {dong}'.split()))


def names_in_answers():
    d = F.read_json(os.path.join(M.CACHE, 'b-visit-0.json'))
    return {e['name'] for q in d['results'] for r in q['responses'] for e in r.get('entities') or []}


def read_table():
    try:
        with open(TABLE, encoding='utf-8') as f:
            rows = [l.rstrip('\n').split('\t') for l in f if l.strip()]
    except FileNotFoundError:
        return {}
    return {r[0]: dict(zip(HEAD, r)) for r in rows[1:]}


def write_table(rows):
    with open(TABLE, 'w', encoding='utf-8') as f:
        f.write('\t'.join(HEAD) + '\n')
        for r in sorted(rows.values(), key=lambda r: (r['use'] != 'yes', r['name'])):
            f.write('\t'.join(re.sub(r'\s+', ' ', str(r[h])) for h in HEAD) + '\n')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--all', action='store_true')
    table = {} if ap.parse_args().all else read_table()
    new = sorted(names_in_answers() - set(table))
    print('새 이름', len(new))
    if new:
        hand = {n: HAND[n] for n in new if n in HAND}
        found, types, up = lookup({v for n in new for v in variants(n)} | {q for q, _ in hand.values() if q and not re.fullmatch(r'Q\d+', q)})
        points = by_id({q for q, _ in hand.values() if q and re.fullmatch(r'Q\d+', q)} | {'Q490981'})
        where = Where(M.load_raw() if os.path.exists(M.ZIP) else M.load_shops()[0])
        for n in new:
            q, lat, lng, label, ok, why = find(n, found, up)
            if n in hand:
                to, why = hand[n]
                if not to:
                    q, ok = None, False
                elif to in points:
                    q, (lat, lng, label), ok = to, points[to], True
                else:
                    q, lat, lng, label, ok, _ = find(to, found, up)
                    if not ok:
                        sys.exit(f'HAND 의 이름을 찾지 못했습니다: {to}')
            sido, sgg, addr = where(lat, lng) if ok else ('', '', '')
            table[n] = dict(name=n, use='yes' if ok else 'no', why=why, label=label, qid=q or '', lat=round(lat, 6) if ok else '', lng=round(lng, 6) if ok else '',
                            sido=sido, sgg=sgg, addr=addr, types=' / '.join(sorted(types[q])) if q else '')
            print('\t'.join(str(table[n][h]) for h in HEAD))
        write_table(table)
    print('표', len(table), '넣음', sum(r['use'] == 'yes' for r in table.values()))
