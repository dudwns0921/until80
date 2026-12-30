"""AI 가 전국 질문에서 추천한 브랜드의 지점을 상가 표에서 찾는다.

원칙: 상호가 브랜드 이름으로 시작하고 업종도 맞을 때만 지점으로 본다.
표에 없는 새 브랜드는 넣지 않고 이름만 알린다. 사람이 보고 BRANDS 나 OUT 에 더한다.
"""
import collections, hashlib, math, re

import match as M

ENOUGH = 3   # 한 질문에서 이만큼의 AI 가 말해야 한다
LIMIT = 10   # 충전소 하나에 넣는 브랜드 수

BURGER = {'버거', '경양식', '피자', '백반/한정식', '치킨'}  # 상가 자료는 햄버거집을 여러 업종으로 적는다
SNACK = {'김밥/만두/분식'}
MALA = {'마라탕/훠궈', '중국집'}
CUTLET = {'일식 카레/돈가스/덮밥', '경양식', '일식 회/초밥'}
GRILL = {'경양식', '백반/한정식', '패밀리레스토랑', '파스타/스테이크'}

Brand = collections.namedtuple('Brand', 'name cat said shop kinds')
# said: GenRank 가 쓰는 이름들. shop: 상호의 앞부분(기호와 띄어쓰기를 뺀 것). kinds: 맞는 업종
BRANDS = [Brand(*b) for b in (
    ('투썸플레이스', 'cafe', ('투썸', '투썸플레이스'), r'투썸플레이스', {'카페', '백반/한정식'}),
    ('이디야커피', 'cafe', ('이디야', '이디야커피'), r'이디야(?:커피)?(?:랩|숍)?', {'카페'}),
    ('빽다방', 'cafe', ('빽다방',), r'빽다방', {'카페'}),
    ('컴포즈커피', 'cafe', ('컴포즈커피',), r'컴포즈커피', {'카페'}),
    ('메가커피', 'cafe', ('메가커피', '메가엠지씨커피', '메가MGC커피'), r'메가(?:엠지씨|mgc)?커피|메가(?:엠지씨|mgc)', {'카페', '그 외 기타 간이 음식점'}),
    ('더벤티', 'cafe', ('더벤티',), r'더벤티', {'카페'}),
    ('텐퍼센트커피', 'cafe', ('텐퍼센트스페셜티커피', '텐퍼센트커피'), r'텐퍼센트(?:스페셜티)?(?:커피)?', {'카페'}),
    ('할리스', 'cafe', ('할리스', '할리스커피'), r'할리스(?:커피)?', {'카페'}),
    ('스타벅스', 'cafe', ('스타벅스',), r'스타벅스', {'카페'}),
    ('블루보틀', 'cafe', ('블루보틀',), r'블루보틀(?:커피)?', {'카페'}),
    ('폴바셋', 'cafe', ('폴바셋',), r'폴바셋', {'카페', '중국집', '백반/한정식'}),  # 상가 자료가 절반을 중국집 · 한식으로 적는다
    ('테라로사', 'cafe', ('테라로사',), r'테라로사(?:커피)?', {'카페'}),
    ('뚜레쥬르', 'cafe', ('뚜레쥬르',), r'뚜레[쥬주]르(?:카페)?', {'빵/도넛', '카페'}),
    ('파리바게뜨', 'cafe', ('파리바게뜨', '파리바게트'), r'파리바[게케][뜨트](?:카페)?', {'빵/도넛', '카페'}),
    ('삼송빵집', 'cafe', ('삼송빵집',), r'삼송빵집', {'빵/도넛', '카페'}),
    ('이성당', 'cafe', ('이성당',), r'이성당', {'빵/도넛'}),
    ('버거킹', 'dining', ('버거킹',), r'버거킹', BURGER),
    ('맘스터치', 'dining', ('맘스터치',), r'맘스터치', BURGER),
    ('맥도날드', 'dining', ('맥도날드',), r'(?:한국)?맥도날드', BURGER),
    ('롯데리아', 'dining', ('롯데리아',), r'롯데리아', BURGER),
    ('파이브가이즈', 'dining', ('파이브가이즈',), r'파이브가이즈', BURGER),
    ('신전떡볶이', 'dining', ('신전떡볶이',), r'신전떡[볶복뽁]이', SNACK),
    ('청년다방', 'dining', ('청년다방 (떡볶이 프랜차이즈)', '청년다방'), r'청년다방', SNACK),
    ('죠스떡볶이', 'dining', ('죠스떡볶이',), r'죠스떡볶이', SNACK),
    ('우리할매떡볶이', 'dining', ('우리할매떡볶이',), r'우리할매떡[볶복뽁]이', SNACK),
    ('탕화쿵푸마라탕', 'dining', ('탕화쿵푸마라탕', '탕화쿵푸'), r'탕화쿵푸(?:마라탕)?', MALA),
    ('라화쿵부', 'dining', ('라화쿵푸', '라화쿵부'), r'라화쿵[부푸](?:마라탕)?', MALA),
    ('춘리마라탕', 'dining', ('춘리마라탕',), r'춘리마라탕', MALA),
    ('소림마라', 'dining', ('소림마라',), r'소림마라(?:탕)?', MALA),
    ('마라공방', 'dining', ('마라공방',), r'마라공방(?:마라탕)?', MALA),
    ('라홍방마라탕', 'dining', ('라홍방마라탕', '라홍방'), r'라홍방(?:마라탕)?', MALA),
    ('샐러디', 'dining', ('샐러디',), r'샐러디(?!아)', {'피자', '김밥/만두/분식', '토스트/샌드위치/샐러드', '경양식', '그 외 기타 간이 음식점', '백반/한정식', '카페', '버거'}),
    ('한솥도시락', 'dining', ('한솥도시락', '한솥'), r'한솥(?:도시락)?(?!밥|식당)', {'백반/한정식'}),
    ('본죽', 'dining', ('본죽&비빔밥', '본죽'), r'본죽(?:[앤엔]?비빔밥)?(?:카페|cafe)?', {'백반/한정식'}),
    ('홍익돈까스', 'dining', ('홍익돈까스',), r'홍익돈[까가]스', CUTLET),
    ('최고당돈가스', 'dining', ('최고당돈가스',), r'최고당돈[까가]스', CUTLET),
    ('스시로', 'dining', ('스시로',), r'스시로(?:한국)?(?![꼬운니이드지로만])', {'일식 회/초밥'}),
    ('쿠라스시', 'dining', ('쿠라스시',), r'쿠라스시', {'일식 회/초밥'}),
    ('갓덴스시', 'dining', ('갓덴스시',), r'갓덴스시', {'일식 회/초밥'}),
    ('아웃백 스테이크하우스', 'dining', ('아웃백 스테이크하우스',), r'아웃백(?:스테이크하우스)?', GRILL),
    ('매드포갈릭', 'dining', ('매드포갈릭',), r'매드포갈릭', GRILL),
)]
# 3곳 이상이 말해도 넣지 않는 브랜드와 까닭
OUT = {
    '성심당': '대전 한 도시의 빵집', '태극당': '한 도시의 빵집',
    '두끼': '무한리필', '애슐리 퀸즈': '뷔페라 오래 머묾', '빕스': '뷔페라 오래 머묾', '명륜진사갈비': '무한리필', '고기싸롱': '무한리필', '육미제당': '무한리필',
    '동대문 엽기떡볶이': '배달 위주', '배떡': '배달 위주', '본도시락': '배달 위주', '두찜': '배달 위주',
}
# 배달 주방이나 다른 가게가 앞 이름만 같은 것
NOT_A_BRANCH = re.compile(r'딜리버리|배달|공유주방|무인|부동산|캡슐|자판기|지사$|지회$|본사|물류|교육장')
START = [(re.compile(b.shop), b) for b in BRANDS]
SAID = {n: b for b in BRANDS for n in b.said}


def brand_of(name):
    """(브랜드, 나머지 이름) 또는 (None, '')"""
    s = M.norm(name)
    for rx, b in START:
        if (m := rx.match(s)) and not NOT_A_BRANCH.search(s):
            rest = s[m.end():]
            return b, rest
    return None, ''


def is_branch(s):
    b, _ = brand_of(s.name)
    return bool(b) and s.big == '음식' and s.kind in b.kinds


def label(brand, rest, branch):
    """'투썸플레이스판교' + '역점' → '투썸플레이스 판교역점'. 지점 이름을 모르면 브랜드 이름만."""
    br = M.norm(branch)
    if rest.endswith('점') and br and not br.endswith('점') and len(rest) < 3:
        tail = br + rest  # '파리바게뜨청점' + '만안구'
    else:
        tail = rest if rest.endswith('점') or rest.endswith(br) else rest + br
    if brand.name == '스타벅스' and not rest and 1 < len(br) <= 14 and br != '코리아' and not br.endswith('점'):
        tail = br + '점'  # 스타벅스는 지점 이름을 '점' 없이 적는다
    return f'{brand.name} {tail.upper()}' if 2 < len(tail) <= 16 and re.search(r'(?:점|역|dt|di)$', tail) else brand.name


def ranked(asked):
    """브랜드마다 가장 많은 AI 가 말한 질문 하나. asked: [(질문, {번호: 언급})]

    같은 브랜드의 여러 이름은 질문 안에서 합친다. AI 마다 큰 쪽 주 수를 쓰고 더하지 않는다. 질문끼리도 더하지 않는다.
    (넣을 브랜드 {이름: (브랜드, 질문, 언급)}, 3곳 이상이 말했지만 표에 없는 이름)"""
    best, unknown = {}, set()
    for q, said in asked:
        merged = {}
        for e in said.values():
            b = SAID.get(e['name'])
            if not b:
                if len(e['models']) >= ENOUGH and e['name'] not in OUT:
                    unknown.add(e['name'])
                continue
            merged.setdefault(b.name, (b, []))[1].append(e)
        for name, (b, es) in merged.items():
            cells = collections.Counter()
            for e in es:
                cells |= collections.Counter(q['cells'].get(e['id'], {}))
            models = [m for m in dict.fromkeys(m for e in es for m in e['models'])]
            top = max(es, key=lambda e: (sum(q['cells'].get(e['id'], {}).values()), len(e['models']), e['slug']))
            x = dict(id=top['id'], slug=top['slug'], name=b.name, models=models, texts=[t for e in es for t in e['texts']])
            own = dict(q, cells={**q['cells'], top['id']: dict(cells)})
            key = (len(models), sum(cells.values()), q['slug'])
            if len(models) >= ENOUGH and (name not in best or key > best[name][0]):
                best[name] = key, b, own, x
    return {n: v[1:] for n, v in best.items()}, sorted(unknown)


def nearest(near_branches, local, places):
    """충전소에 더할 [(거리, 지점)]. 브랜드마다 가장 가까운 지점 하나, 많이 추천한 순으로 LIMIT 개까지.

    near_branches: [(거리, 지점)]. local: 이미 넣은 그 지역 장소에 든 브랜드 이름들. places: {브랜드: 장소 틀}"""
    first = {}
    for m, b in sorted(near_branches, key=lambda x: (x[0], x[1].id)):
        if b.brand not in local:
            first.setdefault(b.brand, (m, b))
    return sorted(first.values(), key=lambda x: (-places[x[1].brand]['ai'], -places[x[1].brand]['sum'], x[0], x[1].id))[:LIMIT]


Branch = collections.namedtuple('Branch', 'id brand name lat lng addr sido sgg')


def branches(shops):
    """지점 목록. 같은 주소나 30m 안에 두 번 올라온 것은 하나로 친다."""
    out, at, addrs = [], collections.defaultdict(list), set()
    rows = []
    for s in shops:
        if s.big == '음식' and (b := brand_of(s.name))[0] and s.kind in b[0].kinds:
            rows.append((b[0], label(b[0], b[1], s.branch), s))
    # 스시로는 짧은 이름이라 지점 이름이 있어야 한다. 이름만 있는 줄에는 본사와 동네 초밥집이 섞여 있다
    rows = [r for r in rows if r[0].name != '스시로' or r[1] != '스시로']
    # 지점 이름이 있는 줄을 먼저 남긴다
    for b, name, s in sorted(rows, key=lambda r: (r[0].name, r[1] == r[0].name, r[1], r[2].addr, r[2].lng)):
        key = (b.name, int(s.lat * 1000), int(s.lng * 1000))
        close = [o for i in (-1, 0, 1) for j in (-1, 0, 1) for o in at[(b.name, key[1] + i, key[2] + j)]]
        if (b.name, s.addr) in addrs or any(meters(o, s) < 30 for o in close):
            continue
        addrs.add((b.name, s.addr))
        x = Branch('b-' + hashlib.sha256(f'{b.name}|{s.addr}'.encode()).hexdigest()[:9], b.name, name, round(s.lat, 6), round(s.lng, 6), s.addr, s.sido, s.sgg)
        at[key].append(x)
        out.append(x)
    # 한 시군구에 같은 지점이 다른 주소로 둘이면 하나는 옮기기 전 자리다. 어느 쪽인지 몰라 둘 다 뺀다
    twice = collections.Counter((x.sido, x.sgg, x.name) for x in out if x.name != x.brand)
    return [x for x in out if twice[(x.sido, x.sgg, x.name)] < 2]


def meters(a, b):
    return 6371000 * math.hypot(math.radians(b.lng - a.lng) * math.cos(math.radians((a.lat + b.lat) / 2)), math.radians(b.lat - a.lat))
