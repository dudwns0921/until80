"""GenRank 의 장소 이름을 상가(상권)정보의 가게와 잇는다.

원칙: 모르면 잇지 않는다. 같은 이름이 두 곳이면 버리고, 답변에 적힌 주소와 어긋나도 버린다.
흔한 이름은 주소나 지점 이름이 맞을 때만 잇는다.
"""
import collections, csv, io, json, lzma, os, re, zipfile
from multiprocessing import Pool

CACHE = os.path.expanduser(os.environ.get('UNTIL80_CACHE', '~/.cache/genrank'))
ZIP = os.path.join(CACHE, 'pub', 'shops', 'shops.zip')
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data')
SHOPS, STATIONS = os.path.join(DATA, 'shops.tsv.xz'), os.path.join(DATA, 'stations.tsv.xz')

CAFE_KINDS = {'카페', '빵/도넛', '떡/한과', '아이스크림/빙수'}
# 음식 갈래별 질문에 나온 곳은 업종으로 한 번 더 견준다
CUISINE = {
    'chinese': {'중국집', '마라탕/훠궈'},
    'japanese': {'일식 회/초밥', '일식 카레/돈가스/덮밥', '일식 면 요리', '기타 일식 음식점'},
    'western': {'경양식', '파스타/스테이크', '기타 서양식 음식점', '패밀리레스토랑', '피자', '버거'},
    'korean': {'백반/한정식', '돼지고기 구이/찜', '국/탕/찌개류', '국수/칼국수', '횟집', '해산물 구이/찜', '닭/오리고기 구이/찜', '족발/보쌈', '곱창 전골/구이', '소고기 구이/찜',
               '냉면/밀면', '기타 한식 음식점', '전/부침개', '복 요리 전문'},
}

Shop = collections.namedtuple('Shop', 'name branch big kind sido sgg hdong bdong road addr lng lat')
COLS = ('상호명', '지점명', '상권업종대분류명', '상권업종소분류명', '시도명', '시군구명', '행정동명', '법정동명', '도로명', '도로명주소', '경도', '위도')

SIDO = {'seoul': '서울', 'busan': '부산', 'daegu': '대구', 'incheon': '인천', 'gwangju': '전남광주', 'daejeon': '대전',
        'ulsan': '울산', 'sejong': '세종', 'jeju': '제주', 'gg': '경기'}
GWANGJU_GU = {'동구', '서구', '남구', '북구', '광산구'}  # 통합 뒤 시도명이 전남과 같아서 구 이름으로 가른다


def allowed(cat, big, kind):
    if big != '음식':
        return False
    return (kind in CAFE_KINDS) == (cat == 'cafe')


def norm(s):
    return re.sub(r'[^0-9a-z가-힣]', '', re.sub(r'\([^)]*\)', '', s.lower()))


def split_branch(name):
    """마지막 띄어쓰기 뒤가 '…점' 일 때만 지점으로 본다. '가마치통닭본점' 처럼 붙은 이름은 자르지 않는다."""
    s = re.sub(r'\([^)]*\)', ' ', name).strip()
    m = re.fullmatch(r'(.+)\s+(\S*점)', s)
    return (norm(m[1]), norm(m[2])) if m and norm(m[1]) else (norm(s), '')


def in_region(slug, name_ko, level, sido, sgg):
    pre = slug.split('-')[0]
    if level == 'sido':
        return SIDO.get(slug, '?') in sido and (slug != 'gwangju' or sgg in GWANGJU_GU)
    if '-' in slug and pre in SIDO and SIDO[pre] not in sido:
        return False
    return sgg.startswith(name_ko)


class Index:
    """한 지역 안의 가게 찾기표."""

    def __init__(self, shops, aliases=(), common=frozenset()):
        self.common = common  # 전국에 흔한 (분야, 이름)
        self.full, self.base = collections.defaultdict(list), collections.defaultdict(list)
        self.dongs, self.roads = set(), set()
        self.aliases = sorted({norm(a) for a in aliases if len(norm(a)) > 1}, key=len, reverse=True)
        for s in shops:
            base, br = split_branch(s.name)
            br = norm(s.branch) or br
            self.full[norm(s.name + s.branch)].append((s, br))
            if norm(s.name) != norm(s.name + s.branch):
                self.full[norm(s.name)].append((s, br))
            self.base[base].append((s, br))
            self.dongs |= dong_names(s) | {s.sgg.split()[-1]}
            self.roads.add(road_base(s.road.split()[-1])) if s.road else None


def dong_names(s):
    return {re.sub(r'(제?\d+|\d+[·.]\d+)(동|가동)$', r'동', d) for d in (s.hdong, s.bdong) if d} | {d for d in (s.hdong, s.bdong) if d}


def road_base(r):
    """'왕산로12길' 도 '왕산로' 도 '왕산로' 로."""
    m = re.match(r'(.+?(?:대로|로))(?=\d|$|[가-힣]*길)', r)
    return m[1] if m else r


def address_check(text, shop, index):
    """답변에 적힌 도로명 · 동 이름을 가게 주소와 견준다: 'same' | 'conflict' | 'unknown'."""
    if not text:
        return 'unknown'
    addr = norm(shop.addr)
    roads = [(m[1], m[2]) for m in re.finditer(r'([가-힣]+(?:대로|로|길)(?:\s?\d+번?[가-힣]?길)?)\s?(\d+(?:-\d+)?)(?!\d|:\d|,\d{3}|\s?(?:분|원|층|호선|번\s?출구|시|km|m\b))', text)
             if road_base(re.sub(r'\s', '', m[1])) in index.roads]
    if roads:
        for r, n in roads:
            if re.search(re.escape(norm(r)) + n.replace('-', '') + r'(?!\d)', addr):
                return 'same'
        mine = road_base(shop.road.split()[-1]) if shop.road else ''
        if all(road_base(re.sub(r'\s', '', r)) != mine for r, _ in roads):
            return 'conflict'
        return 'conflict' if all(norm(r) != norm(shop.road.split()[-1]) for r, _ in roads) else 'unknown'
    said = {d for d in re.findall(r'(?<![가-힣])([가-힣]{1,4}\d{0,2}(?:동|읍|면|구|\d가))(?=[^가-힣]|에|의|로|쪽|인근|$)', text) if d in index.dongs}
    # 번지 없이 길 이름만 적힌 답: '(북구 우치로)'
    said |= {r for r in re.findall(r'(?<![가-힣])([가-힣]{2,}(?:대로|로))(?=[^가-힣0-9]|에 |$)', text) if r in index.roads}
    # '해운대에 있어요' 처럼 구를 떼고 적은 이름. 짧은 이름은 다른 뜻일 수 있어 세 글자부터 본다
    said |= {d for d in index.dongs if d.endswith('구') and len(d) > 3 and re.search(r'(?<![가-힣])' + d[:-1] + r'(?![가-힣]*구)', text)}
    if said:
        mine = dong_names(shop) | {shop.sgg.split()[-1]} | ({road_base(shop.road.split()[-1])} if shop.road else set())
        # '가락1동' 과 '가락동' 은 같은 동네다
        plain = lambda ds: {re.sub(r'제?\d+(?=동$|가$)', '', d) for d in ds}
        if said & mine or plain(said) & plain(mine):
            return 'same'
        # 가게가 있는 길 이름이 나오면 동 이름은 옆 동네를 말한 것일 수 있다
        return 'unknown' if shop.road and road_base(shop.road.split()[-1]) in text else 'conflict'
    return 'unknown'


def other_town(branch, shop, index):
    """'가경본점' 의 가경동이 이 지역에 있는데 가게가 그 동이나 구에 없다."""
    m = re.fullmatch(r'([가-힣]{2,}?)(?:본점|직영점|점)', branch or '')
    return bool(m) and m[1] + '동' in index.dongs and m[1] + '동' not in dong_names(shop) and m[1] not in shop.sgg and m[1] not in shop.road


def match(name, cat, index, text=''):
    """이을 가게 하나 또는 None. text 는 그 장소를 말한 답변 줄."""
    return explain(name, cat, index, text)[0]


def explain(name, cat, index, text='', cuisines=()):
    """(가게, 까닭). cuisines 는 이 이름이 나온 음식 갈래. 같은 이름이 여럿일 때 업종이 맞는 곳이 하나면 그곳이다."""
    full = norm(name)
    base, branch = split_branch(name)
    if len(base) < 2:
        return None, 'too short'
    tries = [(full, base, branch)]
    for a in index.aliases:  # '원주 어떤카페' → '어떤카페'
        if full.startswith(a) and len(full) - len(a) > 1 and base.startswith(a) and len(base) - len(a) > 1:
            tries.append((full[len(a):], base[len(a):], branch))
            break
    for f, b, br in tries:
        ok = lambda s: allowed(cat, s.big, s.kind)
        found = [s for s, _ in index.full.get(f, ()) if ok(s)]
        if not found:
            # 지점 이름이 서로 다르면 다른 가게다. 한쪽에만 있으면 하나뿐일 때 잇는다
            found = [s for s, sb in index.base.get(b, ()) if ok(s) and (not br or not sb or br == sb)]
        if not found:
            continue
        # 같은 가게가 두 번 올라온 것(10m 안팎)은 한 곳으로 센다
        spots = {(round(s.lng, 4), round(s.lat, 4)): s for s in found}
        how = 'ok'
        if len(spots) > 1:
            right = [s for s in spots.values() if any(s.kind in CUISINE[c] for c in cuisines)]
            if len(right) != 1:
                return None, 'many places'
            spots, how = {0: right[0]}, 'ok by cuisine'
        s = next(iter(spots.values()))
        seen = address_check(text, s, index)
        if how != 'ok' and seen != 'same':  # 갈래만으로 고르면 다른 동네 집일 때가 있었다
            return None, 'many places'
        if seen != 'same' and other_town(br, s, index):
            return None, 'address conflict'
        if seen == 'conflict':
            return None, 'address conflict'
        sbase, sbr = split_branch(s.name)
        if (cat, sbase) in index.common and seen != 'same' and not (br and br == (norm(s.branch) or sbr)):
            return None, 'common name'
        return s, how
    return None, 'no match'


def _load(name):
    out = []
    with zipfile.ZipFile(ZIP) as z, z.open(name) as fh:
        rd = csv.reader(io.TextIOWrapper(fh, encoding='utf-8-sig', newline=''))
        h = next(rd)
        ix = [h.index(c) for c in COLS]
        for r in rd:
            if r[ix[2]] != '음식':
                continue
            try:
                out.append(Shop(*(r[i].strip() for i in ix[:10]), float(r[ix[10]]), float(r[ix[11]])))
            except ValueError:
                pass
    return out


def load_raw():
    """원본 zip 에서 읽는다. slim.py 만 쓴다."""
    with zipfile.ZipFile(ZIP) as z:
        names = sorted((n for n in z.namelist() if n.endswith('.csv')), key=lambda n: -z.getinfo(n).file_size)
    with Pool(6) as p:
        return [s for part in p.imap_unordered(_load, names) for s in part]


COMMON = 6


def common_names(shops):
    """전국에 6곳 이상 있는 이름. 주소로 확인되지 않으면 다른 지점이나 같은 이름의 가게일 때가 많다."""
    at = collections.defaultdict(set)
    for s in shops:
        cat = 'cafe' if s.kind in CAFE_KINDS else 'dining'
        at[(cat, split_branch(s.name)[0])].add(s.addr)
    return frozenset(k for k, v in at.items() if len(v) >= COMMON)


def read_tsv(path):
    with lzma.open(path, 'rt', encoding='utf-8', newline='\n') as f:
        for line in f:
            yield line.rstrip('\n').split('\t')


def load_shops():
    """저장소의 작은 표에서 (가게 목록, 전국에 흔한 이름)"""
    shops, common = [], set()
    for r in read_tsv(SHOPS):
        if r[0] == '#common':
            common.add((r[1], r[2]))
        else:
            shops.append(Shop(*r[:10], float(r[10]), float(r[11])))
    return shops, frozenset(common)


def region_indexes(regions, shops, common):
    by = collections.defaultdict(list)
    for s in shops:
        by[(s.sido, s.sgg)].append(s)
    return {r['slug']: Index([s for (sd, sg), l in by.items() if in_region(r['slug'], r['name_ko'], r['level'], sd, sg) for s in l],
                             [re.sub(r'(특별자치도|특별자치시|광역시|시|구|군)$', '', r['name_ko'].split()[-1])] + r['aliases'], common)
            for r in regions}


def load_regions():
    with open(os.path.join(CACHE, 'regions.json')) as f:
        return json.load(f)['regions']
