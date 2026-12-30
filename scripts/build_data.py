#!/usr/bin/env python3
"""캐시에 받아 둔 자료로 화면이 읽을 정적 JSON 을 만든다: src/data/meta.json, src/data/prev.json, public/data/<지역>.json

읽는 것: GenRank 답(캐시), scripts/data 의 상가 · 충전소 · 가 볼 만한 곳 표, src/data/prev.json(지난 실행이 남긴 장소 표시)
답변 원문은 쓰지 않는다. 장소마다 80자 이내 인용 한 문장만 남긴다.
"""
import collections, glob, hashlib, json, math, os, re, shutil, sys, urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import brands as X
import fetch as F
import match as M
import visits as V

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CATS = ('cafe', 'dining', 'visit')
NEAR = 540
MIN_PLACES = 10
# 지역 질문은 답변에 인용된 링크, 지역 장소는 검색 결과에 나온 주소에서 확인한 형식
SITE = 'https://www.genrank.com/ko-kr'
CHARGING = re.compile(r'전기차|전기\s?자동차|충전소|충전기|(?:급속|완속|차량)\s?충전|(?<![A-Za-z])EV(?![A-Za-z])|테슬라|슈퍼차저')

MENUS = {
    'cafe': '''소금빵 크루아상 크로와상 크로플 베이글 스콘 마들렌 휘낭시에 까눌레 카눌레 마카롱 다쿠아즈 티라미수 바스크치즈케이크 치즈케이크 당근케이크
생크림케이크 롤케이크 쉬폰케이크 시폰케이크 파운드케이크 조각케이크 수플레팬케이크 수플레 팬케이크 케이크 타르트 에그타르트 몽블랑 밀푀유 에클레어 푸딩 바나나푸딩 브라우니
쿠키 도넛 와플 식빵 바게트 치아바타 깜빠뉴 캄파뉴 사워도우 단팥빵 앙버터 팥빵 크림빵 마늘빵 명란바게트 꽈배기 샌드위치 토스트 프렌치토스트 파니니 브런치 샐러드
팥빙수 빙수 젤라또 젤라토 아이스크림 소프트아이스크림 요거트 약과 개성주악 인절미 가래떡 찹쌀떡 붕어빵 호두과자 화과자 양갱 모나카 두바이쫀득쿠키
에스프레소 아메리카노 핸드드립 드립커피 필터커피 콜드브루 카페라떼 바닐라라떼 말차라떼 녹차라떼 흑임자라떼 쑥라떼 고구마라떼 밤라떼 크림라떼 달고나라떼 카푸치노 플랫화이트 아인슈페너 비엔나커피
밀크티 말차 쌍화차 대추차 생강차 유자차 수정과 식혜 미숫가루 에이드 레몬에이드 자몽에이드 스무디 밀크쉐이크 핫초코 뱅쇼''',
    'dining': '''국밥 돼지국밥 순대국밥 순댓국 소머리국밥 콩나물국밥 굴국밥 선지국밥 해장국 뼈해장국 선지해장국 설렁탕 곰탕 갈비탕 도가니탕 삼계탕 감자탕 추어탕 매운탕 알탕 대구탕 육개장 닭곰탕 닭한마리 어탕국수
부대찌개 김치찌개 된장찌개 순두부찌개 순두부 청국장 짜글이 전골 만두전골 곱창전골 버섯전골 두루치기 제육볶음 오징어볶음 낙지볶음 주꾸미볶음 쭈꾸미볶음 닭갈비 닭볶음탕 찜닭 아귀찜 아구찜 해물찜 갈비찜 소갈비찜 등갈비찜 코다리찜 해물탕 조개탕 연포탕
삼겹살 오겹살 목살 항정살 가브리살 돼지갈비 소갈비 양념갈비 이동갈비 떡갈비 LA갈비 한우 등심 안심 차돌박이 육회 육사시미 불고기 갈매기살 곱창 막창 대창 양꼬치 양갈비 족발 보쌈 수육 닭구이 오리구이 오리백숙 백숙 장어구이 민물장어 생선구이 고등어구이 갈치조림 고등어조림 간장게장 양념게장 게장 꼬막비빔밥
비빔밥 돌솥밥 솥밥 쌈밥 보리밥 김밥 충무김밥 볶음밥 덮밥 규동 카이센동 텐동 가츠동 회덮밥 오므라이스 카레 백반 한정식
칼국수 바지락칼국수 해물칼국수 들깨칼국수 닭칼국수 수제비 잔치국수 비빔국수 콩국수 막국수 고기국수 밀면 평양냉면 함흥냉면 물냉면 비빔냉면 냉면 쫄면 우동 소바 메밀국수 라멘 돈코츠라멘 탄탄면 쌀국수 분짜 반미 팟타이 똠얌꿍 마라탕 마라샹궈 훠궈
짜장면 간짜장 짬뽕 탕수육 꿔바로우 유린기 깐풍기 마파두부 멘보샤 딤섬 샤오롱바오 동파육 북경오리 만두 군만두 찐만두 손만두
초밥 모둠초밥 스시 오마카세 사시미 모둠회 물회 회무침 방어회 참치회 대게 킹크랩 새우튀김 돈까스 돈카츠 히레카츠 로스카츠 치즈돈까스 규카츠 오코노미야키 야키토리 타코야키 샤브샤브 스키야키 텐푸라
파스타 생면파스타 봉골레 까르보나라 라자냐 뇨끼 리조또 리소토 스테이크 피자 화덕피자 햄버거 수제버거 치즈버거 버거 타코 부리토 샐러드 샌드위치 브런치 에그베네딕트 프렌치토스트 파에야 감바스 케밥
떡볶이 순대 튀김 어묵 파전 해물파전 빈대떡 감자전 김치전 육전 메밀전병 두부김치 묵밥 도토리묵 치킨 프라이드치킨 양념치킨 통닭 닭강정 닭발 똥집튀김''',
}
MENUS = {c: sorted({w for w in s.split() if len(w) > 1}, key=len, reverse=True) for c, s in MENUS.items()}
# 낱말 사이가 띄어져 있어도 찾는다. 다른 낱말의 꼬리(예: '한우리')에 걸리지 않게 뒤를 본다
MENU_RE = {c: re.compile('|'.join(r'\s?'.join(map(re.escape, w)) for w in ws)) for c, ws in MENUS.items()}
SAME = {'크로와상': '크루아상', '카눌레': '까눌레', '젤라토': '젤라또', '쭈꾸미볶음': '주꾸미볶음', '아구찜': '아귀찜', '돈카츠': '돈까스', '스시': '초밥',
        '리소토': '리조또', '시폰케이크': '쉬폰케이크', '캄파뉴': '깜빠뉴', '순댓국': '순대국밥'}
NEGATIVE = re.compile(r'말고|없(?:습니다|어요|다|는|고|으)|품절|단종|아니(?:라|고|며)|않(?:습니다|아요|는|고)|대신|근처|인근|주변|옆|맞은편|함께\s?들르')
VOLATILE = re.compile(r'\d{1,2}:\d{2}|\d[\d,]*\s?(?:만\s?)?원|\d{1,2}시|휴무|영업|웨이팅|대기|평점|별점|★|\d{2,4}-\d{3,4}|주소|위치:|라스트\s?오더|진행\s?중|~\s?20\d\d')
# AI 화면이 늘 붙이는 안내문은 장소를 말한 것이 아니다
# 확인하라는 말, 지금 하는 전시, 값이 든 문장은 인용으로 쓰지 않는다
NOTICE = re.compile(r'\d{1,2}월\s?\d{1,2}일|종료|까지 열리|이번 주말|이번 달|추운 날씨|확인\s?필요|확인이 필요|확인을 권|작품|활용한 전시|그림들|\d만\s?\d?천?\s?원|AI\s?답변|정확하지 않은 정보|방문 전|확인해|확인하|링크|후기에서는|검색 결과')

# 브랜드 질문의 답에는 가맹점 수와 매출 이야기가 많다. 들를 사람에게는 쓸모가 없다
TRADE = re.compile(r'가맹|매출|창업|점포|매장\s?수|투자|임대|집계|확장|순위|\d위|별 \d|영양정보|kcal|[\d,]{3,}\s?개|조사에|브랜드평판|같은 글|표준 매뉴얼|개로 ')

LEAD = re.compile(r'^[\s>#*•·\-–—]*(?:\d{1,2}[.)]\s*)?[\s*_"“‘\'\[\u2460-\u2473\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F\u20E3]*')


def clean(s):
    s = re.sub(r'\(?\[([^\]]*)\]\(https?://[^)\s]*\)\)?', lambda m: '' if re.search(r'\.\w{2,}$', m[1]) else m[1], s)
    s = re.sub(r'\(?https?://\S+', '', s)
    s = re.sub(r'(?:\[\d+(?:,\s*\d+)*\]\s*)+', '', s)
    s = re.sub(r'<br\s*/?>', ' ', re.sub(r'\*\*|__|`', '', s))
    return re.sub(r'\s+', ' ', re.sub(r'\*(?=\S)|(?<=\S)\*', '', s)).strip()


def starts(line, keys):
    """줄이 이 장소 이름으로 시작하면 이름 뒤의 글을 돌려준다."""
    raw = clean(LEAD.sub('', clean(line), count=1))
    n, end = '', -1
    for i, ch in enumerate(raw[:60]):
        c = re.sub(r'[^0-9a-z가-힣]', '', ch.lower())
        n += c
        if c and n in keys:
            end = i + 1
    if end < 0:
        return None
    rest = raw[end:]
    # 이름 뒤가 다른 낱말로 이어지면 다른 가게다. 지점 이름과 조사는 괜찮다
    m = re.match(r'[0-9A-Za-z가-힣]+', rest)
    return None if m and not re.fullmatch(r'\S{0,8}점(?:은|는|이|에서는|에서)?|은|는|이|가|에서는|에서|의|도', m[0]) else rest


def indent(line):
    return len(line) - len(line.lstrip(' \t'))


def own_text(text, name, others, also=()):
    """그 장소로 시작하는 항목의 글만 뽑는다. 다른 가게 이름이 섞이면 버린다."""
    base, _ = M.split_branch(name)
    keys = {k for k in (M.norm(name), base, *map(M.norm, also)) if len(k) > 1}
    if not keys:
        return []
    foreign = {k for k in others if len(k) > 1 and not any(k in o or o in k for o in keys)}
    lines, out = text.split('\n'), []
    for i, line in enumerate(lines):
        if '|' in line:
            cells = [clean(c) for c in line.strip().strip('|').split('|')]
            at = next((n for n, c in enumerate(cells[:2]) if M.norm(c) in keys), None)
            if at is None:
                continue
            body = [c for c in cells[at + 1:] if c]
        else:
            rest = starts(line, keys)
            if rest is None:  # '고기 · 회식 — 어떤집: 설명' 꼴
                m = re.match(r'(.{2,25}?)(?:\s[—–]\s|\s?:\s)(.+)', clean(LEAD.sub('', clean(line), count=1)))
                if m and not any(k in M.norm(m[1]) for k in foreign):
                    rest = starts(m[2], keys)
            if rest is None or re.match(r'\s*(?:[/,&+]|·|와 |과 |및 |이나 |나 |, )', rest):
                continue
            head, lead = line.lstrip().startswith('#'), indent(line)
            title_only = head or len(M.norm(rest)) < 3 or bool(re.fullmatch(r'\s*\([^)]*\)\s*:?\s*', rest))
            body, blank = [rest], 0
            for nxt in lines[i + 1:i + 9]:
                if not nxt.strip():
                    blank += 1
                    if blank > 1 or not (title_only and len(body) < 3):
                        break
                    continue
                bullet = bool(re.match(r'\s*(?:[-*•]|\d+[.)])\s', nxt))
                if nxt.lstrip().startswith('#') or '|' in nxt or re.match(r'\s*(?:---|\*\*\*)', nxt):
                    break
                if starts(nxt, foreign) is not None:
                    break
                if bullet and indent(nxt) <= lead and not head:
                    break
                if not bullet and not title_only and indent(nxt) <= lead:
                    break
                if starts(nxt, keys) is None:
                    body.append(clean(LEAD.sub('', clean(nxt), count=1)))
                blank = 0
        joined = M.norm(re.sub(r'[()]', ' ', ' '.join(body)))
        if any(k in joined for k in foreign):
            continue
        out.append([re.sub(r'^[\s:：—–\-|)]+', '', clean(b)) for b in body if b.strip()])
    return out


def menus_in(parts, name, cat):
    found = []
    if cat not in MENU_RE:
        return found
    drop = re.compile('|'.join(re.escape(w) for w in sorted({name, re.sub(r'\([^)]*\)', '', name).strip()}, key=len, reverse=True) if w))
    own = M.norm(name)
    for p in parts:
        for s in re.split(r'(?<=[.!?。])\s+|(?<=요)\s(?=[가-힣])', drop.sub(' ', p)):
            if NEGATIVE.search(s):
                continue
            for m in MENU_RE[cat].finditer(s):
                after = s[m.end():m.end() + 1]
                before = s[m.start() - 1:m.start()]
                w = re.sub(r'\s', '', m[0])
                w = SAME.get(w, w)
                # '한우리', '회사' 처럼 다른 낱말 속에 든 것, 가게 이름의 일부는 뺀다
                if re.match(r'[가-힣]', after) and not re.match(r'(?:은|는|이|가|을|를|과|와|의|도|로|나|만|에|류|집|세트|부터|까지|처럼|전문|맛집|같은|등|한|및|들|예요|이에요|입니다)', s[m.end():]):
                    continue
                if re.match(r'[가-힣]', before) and len(w) < 3:
                    continue
                if w in own or w in found:
                    continue
                found.append(w)
    # '치즈케이크' 가 있으면 '케이크' 는 뺀다
    return [w for w in found if not any(w != o and w in o for o in found)]


def menu_counts(texts, name, cat):
    """메뉴마다 그 장소의 글에서 말한 AI 서비스 수. 한 서비스는 여러 번 말해도 하나로 센다."""
    count = collections.Counter(w for _, ps in texts for w in set(menus_in(ps, name, cat)))
    return [dict(name=w, ai=n) for w, n in sorted(count.items(), key=lambda x: (-x[1], -len(x[0]), x[0]))[:5]]


def pick_quote(parts, name, menu, skip=None):
    """80자 이내 한 문장. 가격 · 시간 · 평점처럼 바뀌는 값이 든 문장은 쓰지 않는다."""
    best = None
    for p in parts:
        for s in re.split(r'(?<=[.!?。])\s+|(?<=[요다]\.)\s*', p):
            s = re.sub(r'^(?:대표\s?메뉴|추천\s?메뉴|메뉴|특징|포인트|설명|추천\s?이유|한줄평|분위기|이유)\s*:\s*', '', s.strip(' -–—·:|')).strip()
            s = re.sub(r'\s+([.,!?])', r'\1', s)
            s = re.sub(r'^(?:\([^)]*\)\s*[:：]?|[가-힣0-9 ]{2,14}\s?[:：])\s*', '', s).strip()  # '(정자동) : ' 같은 위치 머리말
            s = re.sub(r'^[\'"’”]?(?:은|는|이|가)\s+', '', s)  # 앞의 가게 이름을 뗀 자리
            s = s.lstrip(' -–—·:|,')
            if NOTICE.search(s) or skip and skip.search(s) or len(s) <= 80 and not re.search(r'[다요죠음임함곳집][.!]?$', s):
                continue
            if len(s) < 12 or VOLATILE.search(s) or re.search(r'[\[\]{}<>|]|https?:|www\.|utm_', s) or s.count('(') != s.count(')'):
                continue
            if len(s) > 80:
                cut = s[:79]
                if ' ' not in cut:
                    continue
                s = cut[:cut.rindex(' ')].rstrip(' ,·') + '…'
            score = (2 if any(w in re.sub(r'\s', '', s) for w in menu) else 0) + (1 if re.search(r'[.다요]$', s) else 0) - (1 if s.endswith('…') else 0) - (2 if re.search(r'지역화폐|제로페이|네이버 예약|주차|반려동물', s) else 0)
            if best is None or score > best[0]:
                best = (score, s)
    return best[1] if best else ''


AI = {'anthropic/': 'Claude', 'google/gemini': 'Gemini', 'openai/': 'ChatGPT', 'serpapi/google-ai-overview': '구글 AI 개요',
      'serpapi/naver-ai-mode': '네이버 AI탭', 'serpapi/naver-ai-overview': '네이버 AI 브리핑'}


def ai_name(model_id):
    for k, v in AI.items():
        if model_id.startswith(k):
            return v
    sys.exit(f'모르는 AI 서비스입니다. AI 표에 이름을 더해야 합니다: {model_id}')


def parse_question(x):
    cells = collections.defaultdict(dict)  # 장소 번호 → AI → 4주 가운데 말한 주 수
    for c in x['cells_4w']['cells']:
        if c['mentions']:
            cells[c['entity_id']][ai_name(c['model_id'])] = c['mentions']
    trials = {}  # AI → 4주 동안 물은 횟수. 새로 생긴 질문은 4보다 적다
    for c in x['cells_4w']['cells']:
        trials[ai_name(c['model_id'])] = max(trials.get(ai_name(c['model_id']), 0), c['trials'])
    return dict(trials=trials, slug=x['question']['slug'], week=x['week_start'], weight={ai_name(m['model_id']): m['weight'] for m in x['models']}, cells=cells,
                answers=[(ai_name(a['model_id']), a.get('response_text') or '', a.get('entities') or [])
                         for a in x['responses'] if (a.get('response_text') or '').strip()])


def read_answers():
    """(cat, region) → 질문 목록. 가 볼 만한 곳은 전국 질문이라 region 이 없다."""
    out = collections.defaultdict(list)
    for cat, leaves in {**F.LEAF, 'visit': ['visit'], 'brand': ['brand']}.items():
        for leaf in leaves:
            files = [f for f in glob.glob(os.path.join(M.CACHE, f'b-{leaf}-*.json')) if re.fullmatch(rf'b-{leaf}-\d+\.json', os.path.basename(f))]
            for f in sorted(files):
                with open(f) as fh:
                    for x in json.load(fh)['results']:
                        q = parse_question(x)
                        q['leaf'] = leaf
                        out[(cat, q['slug'].split('--')[1] if '--' in q['slug'] else None)].append(q)
    return out


def collect(q, also=lambda name: ()):
    """질문 하나의 장소별 언급: AI, 그 장소만 말한 줄."""
    alln = {k for _, _, es in q['answers'] for e in es for k in (M.norm(e['name']), M.split_branch(e['name'])[0])}
    got = {}
    for model, text, es in q['answers']:
        for e in es:
            o = got.setdefault(e['id'], dict(id=e['id'], name=e['name'], slug=e['slug'], models=[], texts=[]))
            if model in o['models']:
                continue
            o['models'].append(model)
            parts = [p for seg in own_text(text, e['name'], alln, also(e['name'])) for p in seg]
            if parts:
                o['texts'].append((model, parts))
    return got


def gather(questions):
    """여러 질문의 언급을 장소마다 모은다: {번호: {id, name, slug, asked: [(질문, 그 질문의 언급)]}}"""
    out = {}
    for q in questions:
        for i, e in collect(q).items():
            if any(m not in q['cells'].get(i, {}) for m in e['models']):
                sys.exit(f"{q['slug']} {e['slug']}: 이번 주에 말했는데 4주 기록이 없습니다")
            out.setdefault(i, dict(id=i, name=e['name'], slug=e['slug'], asked=[]))['asked'].append((q, e))
    return out


def pick_best(asked, name, menu, skip=None):
    """이번 주에 말한 (질문, AI) 가운데 4주 동안 가장 여러 번 말한 것과, 바로 그 질문에서 그 AI 가 한 말.

    질문끼리 주 수를 더하지 않는다. 같으면 쓸 인용이 있는 쪽, 그다음 GenRank 가중치가 큰 쪽."""
    best = None
    for n, (q, e) in enumerate(asked):
        quote = {m: pick_quote(ps, name, menu, skip) for m, ps in e['texts']}
        for ai in e['models']:
            weeks = q['cells'][e['id']].get(ai, 0)
            key = (weeks, bool(quote.get(ai)), q['weight'].get(ai, 0), -n, ai)
            if best is None or key > best[0]:
                best = key, dict(ai=ai, weeks=weeks, quote=quote.get(ai, '')), q['slug']
    return best[1], best[2]


def ai_texts(asked):
    """AI 마다 모든 질문에서 이 장소를 말한 글."""
    out = collections.defaultdict(list)
    for _, e in asked:
        for m, ps in e['texts']:
            out[m] += ps
    return list(out.items())


def most_weeks(asked):
    return max(w for q, e in asked for w in q['cells'][e['id']].values())


def fresh_in(e, asked_all, prev):
    """지난주 답에 없던 곳인가. asked_all 은 같은 지역 · 분야의 모든 질문.

    지난주를 모르는 질문에만 나온 곳은 새롭다고 말하지 않는다. 4주 내내 나온 기록이 있으면 지난주에도 나온 것이다."""
    known = [prev[q['slug']] for q in asked_all if prev.get(q['slug']) is not None]
    if not any(prev.get(q['slug']) is not None for q, _ in e['asked']) or most_weeks(e['asked']) == 4:
        return False
    # 지난주를 모르는 질문에서 두 주 이상 나왔으면 그 가운데 하나가 지난주일 수 있다
    if any(prev.get(q['slug']) is None and max(q['cells'][x['id']].values()) > 1 for q, x in e['asked']):
        return False
    return all(is_fresh(e, p) for p in known)


def tally(asked):
    """(가장 많이 나온 질문과 언급, AI 순서대로 나온 횟수, 물은 횟수). 질문끼리 더하지 않는다."""
    q, e = max(asked, key=lambda x: sum(x[0]['cells'][x[1]['id']].values()))
    c, t = q['cells'][e['id']], q.get('trials') or dict.fromkeys(AI.values(), 4)
    return (q, e), [c.get(a, 0) for a in AI.values()], [t.get(a, 0) for a in AI.values()]


def make_place(e, cat, spot, questions, prev, skip=None):
    asked, texts = e['asked'], ai_texts(e['asked'])
    counts = menu_counts(texts, e['name'], cat)
    # 횟수, 인용, 원문 링크가 모두 같은 질문의 것이어야 화면에서 눌러 확인할 수 있다
    top, by, of = tally(asked)
    best, slug = pick_best([top], e['name'], [m['name'] for m in counts], skip)
    models = {m for _, x in asked for m in x['models']}
    return dict(id=e['slug'], name=e['name'], cat=cat, **spot, ai=len(models), named=[m for m in AI.values() if m in models],
                sum=sum(by), by=by, of=of, best=best, fresh=fresh_in(e, questions, prev), menu=counts,
                entityUrl=f'{SITE}/e/{urllib.parse.quote(e["slug"])}', questionUrl=f'{SITE}/q/{slug}')


class Taken:
    """'OO' 와 'OO 본점' 처럼 다른 번호의 이름이 같은 자리로 이어지면 하나만 남긴다."""

    def __init__(self):
        self.at, self.places, self.same = {}, {}, 0

    def add(self, key, p):
        old = self.at.get(key)
        if old:  # 다른 이름으로라도 지난주에 나왔으면 새로 나온 곳이 아니다
            self.same += 1
            old['fresh'] = p['fresh'] = old['fresh'] and p['fresh']
            if (old['ai'], old['sum']) >= (p['ai'], p['sum']):
                return
            self.places.pop(old['id'], None)
        twin = self.places.get(p['id'])
        if twin and twin['ai'] >= p['ai']:
            return
        self.at[key] = self.places[p['id']] = p


def keys(e):
    """지난주와 견줄 표시 둘: 장소 번호 앞 8자, 지점 이름을 뗀 이름의 해시.

    GenRank 는 '성심당' 과 '성심당 본점' 에 다른 번호를 준다. 번호만 보면 같은 집을 새로 나온 곳이라고 말하게 된다."""
    return {e['id'][:8], '~' + hashlib.sha256(M.split_branch(e['name'])[0].encode()).hexdigest()[:7]}


def marks(answers):
    return sorted({k for es in answers for e in es for k in keys(e)})


def rotate(state, week, now):
    """prev.json 을 넘긴다. state 가 지난주 것이면 그 now 가 prev 가 되고, 같은 주면 prev 를 그대로 둔다.

    한 주를 건너뛰었거나 처음이면 None. 그때는 fetch.py prev 로 지난주를 받아야 한다."""
    before = F.week_before(week)
    if state and state['week'] == before:
        prev = state['now']
    elif state and state['week'] == week and state['prevWeek'] == before:
        prev = {k: v for k, v in state['prev'].items() if k in now}
    else:
        return None
    return dict(week=week, prevWeek=before, now=now, prev=prev)


def prev_from_cache(week, slugs):
    before, out = F.week_before(week), {}
    for s in slugs:
        d = F.read_json(F.prev_file(before, s))
        if not d or d['week_start'] != before:
            sys.exit(f'{s} 의 지난주({before}) 답이 없습니다. python3 scripts/fetch.py prev 를 먼저 돌리세요')
        out[s] = marks(a.get('entities') or [] for a in d['responses'])
    return out


def is_fresh(e, prev):
    """지난주 같은 질문에서 어떤 AI 도 말하지 않았다. 지난주에 없던 질문이면 새로 나왔다고 말하지 않는다."""
    return prev is not None and not any(k in prev for k in keys(e))


def stations():
    return [dict(id=r[0], name=r[1], addr=r[2], lat=float(r[3]), lng=float(r[4]), kw=int(r[5]), free=r[6] == '1') for r in M.read_tsv(M.STATIONS)]


def dist(a, b):
    x = math.radians(b['lng'] - a['lng']) * math.cos(math.radians((a['lat'] + b['lat']) / 2))
    return 6371000 * math.hypot(x, math.radians(b['lat'] - a['lat']))


def find_visits(questions, table, prev):
    """(자리를 아는 곳 [(표의 줄, 장소)], 이번 주에 말한 넣을 곳들, 표에 없는 이름)"""
    taken, unknown, kept = Taken(), [], []
    row_of = {}
    for e in gather(questions).values():
        row = table.get(e['name'])
        if not row:
            unknown.append(e['name'])
        elif row['use'] == 'yes':
            kept.append(e)
            p = make_place(e, 'visit', dict(lat=float(row['lat']), lng=float(row['lng']), addr=row['addr']), questions, prev)
            row_of[p['id']] = row
            taken.add(e['name'] if row['why'].endswith(' 안') else row['qid'], p)
    return [(row_of[i], p) for i, p in taken.places.items()], kept, unknown


ETC = {'서울': ('seoul', '서울'), '경기': ('gyeonggi', '경기'), '인천': ('incheon', '인천'), '강원': ('gangwon', '강원'), '충청북': ('chungbuk', '충북'), '충청남': ('chungnam', '충남'),
       '전북': ('jeonbuk', '전북'), '전남광주': ('jeonnam', '전남'), '경상북': ('gyeongbuk', '경북'), '경상남': ('gyeongnam', '경남'), '부산': ('busan', '부산'), '대구': ('daegu', '대구'),
       '대전': ('daejeon', '대전'), '울산': ('ulsan', '울산'), '세종': ('sejong', '세종'), '제주': ('jeju', '제주')}
BIG = 390_000  # 파일 하나의 크기. 넘으면 충전소를 위도 순으로 나눈다


def etc_of(sido):
    return next((v for k, v in ETC.items() if sido.startswith(k)), None) or sys.exit(f'모르는 시도: {sido}')


class Near:
    """가까운 것 찾기."""

    def __init__(self, items, at):
        self.grid, self.at = collections.defaultdict(list), at
        for x in items:
            la, ln = at(x)
            self.grid[(int(la * 100), int(ln * 100))].append(x)

    def around(self, lat, lng):
        a, b, me = int(lat * 100), int(lng * 100), dict(lat=lat, lng=lng)
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                for x in self.grid.get((a + i, b + j), ()):
                    la, ln = self.at(x)
                    if (d := dist(me, dict(lat=la, lng=ln))) <= NEAR:
                        yield d, x


def brand_places(questions):
    """({브랜드: 장소 틀}, 표에 없는 새 브랜드). 지점마다 자리와 이름만 바꿔 쓴다."""
    also = lambda name: (*X.SAID[name].said, X.SAID[name].name) if name in X.SAID else ()
    got, unknown = X.ranked([(q, collect(q, also)) for q in questions])
    return {n: dict(make_place(dict(x, asked=[(q, x)]), b.cat, dict(lat=0, lng=0, addr=''), [q], {}, TRADE), brand=n) for n, (b, q, x) in got.items()}, unknown


def with_brands(local, station_near, brands, found):
    """(충전소의 near, 쓴 지점들). local: 그 파일의 지역 장소 {번호: 장소}, found: [(거리, 지점)]"""
    # 자리로는 견주지 않는다. 한 건물의 가게는 좌표가 모두 같다
    have = {b.name for n in station_near if (b := X.brand_of(local[n['place']]['name'])[0])}
    add = X.nearest(found, have, brands)
    return sorted(station_near + [{'place': b.id, 'm': round(m)} for m, b in add], key=lambda n: (n['m'], n['place'])), [b for _, b in add]


def branch_place(b, brands):
    return dict(brands[b.brand], id=b.id, name=b.name, lat=b.lat, lng=b.lng, addr=b.addr)


def build(debug=None, state=None):
    regions = M.load_regions()
    answers = read_answers()
    slugs = {r for _, r in answers if r}
    shops, common = M.load_shops()
    idx = M.region_indexes([r for r in regions if r['slug'] in slugs], shops, common)
    ev = stations()
    brands, new_brands = brand_places(answers[('brand', None)])
    if new_brands:
        print('표에 없는 새 브랜드(scripts/brands.py 에 더할지 볼 것)', new_brands)
    points = Near([b for b in X.branches(shops) if b.brand in brands], lambda b: (b.lat, b.lng))
    found = {s['id']: sorted(points.around(s['lat'], s['lng']), key=lambda x: (x[0], x[1].id)) for s in ev}
    home = {i: (f[0][1].sido, f[0][1].sgg) for i, f in found.items() if f}  # 가장 가까운 지점의 시군구
    evs = Near(ev, lambda s: (s['lat'], s['lng']))
    every = [q for l in answers.values() for q in l]
    weeks = {q['week'] for q in every}
    if len(weeks) != 1:
        sys.exit(f'측정 주가 섞였습니다: {sorted(weeks)}')
    week = weeks.pop()
    now = {q['slug']: marks(es for _, _, es in q['answers']) for q in every if q['leaf'] != 'brand'}  # 브랜드는 지난주와 견주지 않는다
    state = rotate(state, week, now) or dict(week=week, prevWeek=F.week_before(week), now=now, prev=prev_from_cache(week, now))
    prev = state['prev']
    n_ans = sum(len(q['answers']) for q in every)
    n_charge = sum(bool(CHARGING.search(t)) for q in every for _, t, _ in q['answers'])
    stat, files, metas, best_weeks = collections.Counter(), {}, [], []
    near_ids, fresh_ids = set(), set()
    ids, close_ids = {c: set() for c in CATS}, {c: set() for c in CATS}
    visits, kept, unknown = find_visits(answers[('visit', None)], V.read_table(), prev)
    best_weeks += [most_weeks(e['asked']) for e in kept]
    placed = set()

    def add_file(slug, name, local, inside, skip=()):
        """그 지역 장소 근처이거나 그 지역 안에 있는 충전소를 담는다."""
        near, by = collections.defaultdict(list), {p['id']: p for p in local}
        for p in local:
            for d, s in evs.around(p['lat'], p['lng']):
                near[s['id']].append({'place': p['id'], 'm': round(d)})
        st, extra = [], {}
        for s in ev:
            if s['id'] in skip or not (s['id'] in near or inside(s)):
                continue
            n, add = with_brands(by, near[s['id']], brands, found[s['id']])
            if n:
                st.append(dict(s, near=n))
                extra.update({b.id: b for b in add})
        files[slug] = dict(slug=slug, name=name, week=week, places=local + [branch_place(extra[i], brands) for i in sorted(extra)], stations=st)

    for r in regions:
        slug = r['slug']
        if slug not in slugs:
            continue
        places = {}
        for cat in ('cafe', 'dining'):
            questions, taken = answers.get((cat, slug), []), Taken()
            for e in gather(questions).values():
                best_weeks.append(most_weeks(e['asked']))
                text = '\n'.join(p for _, ps in ai_texts(e['asked']) for p in ps) + '\n' + ' '.join(re.findall(r'\(([^)]*)\)', e['name']))
                cuisines = {q['leaf'].rsplit('-', 1)[1] for q, _ in e['asked'] if q['leaf'].startswith('places-dining-')}
                shop, why = M.explain(e['name'], cat, idx[slug], text, cuisines)
                stat[cat, why] += 1
                if shop and cuisines and not any(shop.kind in M.CUISINE[c] for c in cuisines):
                    stat[cat, '갈래와 업종이 다름(이음)'] += 1
                if debug is not None:
                    debug.append(dict(region=slug, cat=cat, name=e['name'], why=why, shop=shop and shop._asdict(), text=text, cuisines=sorted(cuisines),
                                      check=shop and M.address_check(text, shop, idx[slug])))
                if shop:
                    spot = dict(lat=round(shop.lat, 6), lng=round(shop.lng, 6), addr=shop.addr)
                    taken.add((shop.name, shop.branch, spot['lat'], spot['lng']), make_place(e, cat, spot, questions, prev))
            stat[cat, 'same shop'] += taken.same
            places.update(taken.places)
        for row, p in visits:
            if M.in_region(slug, r['name_ko'], r['level'], row['sido'], row['sgg']):
                places[p['id']] = p
                placed.add(p['id'])
        pl = sorted(places.values(), key=lambda p: (-p['best']['weeks'], -p['sum'], p['cat'], p['id']))
        add_file(slug, r['name_ko'], pl, lambda s: s['id'] in home and M.in_region(slug, r['name_ko'], r['level'], *home[s['id']]))
        if size_of(files[slug]) > BIG:  # 큰 지역은 브랜드만 있는 충전소를 '그 밖' 파일로 보낸다
            add_file(slug, r['name_ko'], pl, lambda s: False)
        for p in pl:
            ids[p['cat']].add(p['id'])
        for part in split_file(files.pop(slug)):
            files[part['slug']] = part
            metas.append(dict(slug=part['slug'], name=part['name'], places=sum('brand' not in p for p in part['places'])))
    # 75개 지역 밖의 충전소
    seen = {s['id'] for d in files.values() for s in d['stations']}
    rest = collections.defaultdict(lambda: ([], set()))
    for row, p in visits:
        if p['id'] not in placed:
            rest[etc_of(row['sido'])][0].append(p)
    for s in ev:
        if s['id'] in home and s['id'] not in seen:
            rest[etc_of(home[s['id']][0])][1].add(s['id'])
    for (key, name), (pl, mine) in sorted(rest.items()):
        slug = 'etc-' + key
        add_file(slug, name + ' 그 밖', pl, lambda s: s['id'] in mine, skip=seen)
        if not files[slug]['stations']:
            del files[slug]
            continue
        for part in split_file(files.pop(slug)):
            files[part['slug']] = part
            metas.append(dict(slug=part['slug'], name=part['name'], places=len(part['places']), etc=True))
            for p in part['places']:
                if 'brand' not in p:
                    ids[p['cat']].add(p['id'])
                    placed.add(p['id'])
    used, strong = set(), set()
    for d in files.values():
        by = {p['id']: p for p in d['places']}
        for s in d['stations']:
            near_ids.add(s['id'])
            for n in s['near']:
                p = by[n['place']]
                if p['fresh']:
                    fresh_ids.add(s['id'])
                if p['ai'] >= 2:
                    strong.add(s['id'])
                if 'brand' in p:
                    used.add(p['id'])
                else:
                    close_ids[p['cat']].add(p['id'])
    stat['visit', '75개 지역 밖'] = len({p['id'] for _, p in visits} - placed)
    stat['visit', '표에 없는 새 이름'] = len(unknown)
    if unknown:
        print('좌표를 모르는 새 이름(python3 scripts/visits.py 를 돌리면 찾음)', len(unknown), unknown[:10])
    cats = {c: dict(matched=len(ids[c]), within540=len(close_ids[c])) for c in CATS}
    meta = dict(week=week, answers=n_ans, mentionCharging=n_charge, matched=sum(c['matched'] for c in cats.values()), within540=sum(c['within540'] for c in cats.values()),
                cats=cats, brands=len(brands), brandPlaces=len(used), prevWeek=state['prevWeek'], named=len(best_weeks), steady4=best_weeks.count(4), once=best_weeks.count(1),
                stationsNear=len(near_ids), stationsStrong=len(strong), stationsFresh=len(fresh_ids), regions=metas)
    return meta, files, stat, state


def size_of(d):
    return len(json.dumps(d, ensure_ascii=False, separators=(',', ':')).encode())


def split_file(d):
    """너무 크면 충전소를 위도 순으로 똑같이 나눈다. 첫 조각은 slug 와 이름을 그대로 쓴다. 근처 충전소가 없는 장소도 첫 조각에 둔다."""
    n = -(-size_of(d) // BIG)
    if n < 2:
        return [d]
    st = sorted(d['stations'], key=lambda s: (-s['lat'], s['id']))
    alone = {p['id'] for p in d['places']} - {x['place'] for s in st for x in s['near']}
    while True:
        out = []
        for i in range(n):
            mine = st[len(st) * i // n:len(st) * (i + 1) // n]
            need = {x['place'] for s in mine for x in s['near']} | (alone if i == 0 else set())
            out.append(dict(d, slug=d['slug'] + (f'-{i + 1}' if i else ''), name=d['name'] + (f' {i + 1}' if i else ''), places=[p for p in d['places'] if p['id'] in need], stations=sorted(mine, key=lambda s: s['id'])))
        if all(size_of(x) <= BIG for x in out):
            return out
        n += 1


def write(path, d):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + '.part', 'w') as f:
        json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    os.replace(path + '.part', path)
    return os.path.getsize(path)


if __name__ == '__main__':
    meta, files, stat, state = build(state=F.read_json(F.STATE))
    # 어딘가 망가진 채로 덮어쓰지 않는다
    short = [m['slug'] for m in meta['regions'] if not m.get('etc') and m['places'] < MIN_PLACES]
    if short or not files:
        sys.exit(f'장소가 {MIN_PLACES}곳보다 적은 지역: {short}')
    out = os.path.join(ROOT, 'public', 'data')
    # 다른 곳에 다 쓴 다음 폴더를 통째로 바꾼다. 웹 빌드가 반쯤 쓴 자료를 읽지 않는다
    tmp, old = os.path.join(ROOT, '.cache', 'data-new'), os.path.join(ROOT, '.cache', 'data-old')
    for d in (tmp, old):
        shutil.rmtree(d, ignore_errors=True)
    sizes = {s: write(os.path.join(tmp, s + '.json'), d) for s, d in files.items()}
    if os.path.isdir(out):
        os.replace(out, old)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    os.replace(tmp, out)
    write(F.STATE, state)
    write(os.path.join(ROOT, 'src', 'data', 'meta.json'), meta)
    big = max(sizes, key=sizes.get)
    print({k: v for k, v in meta.items() if k != 'regions'}, '지역', len(files), '가장 적은 지역', min((m['places'], m['slug']) for m in meta['regions'] if not m.get('etc')))
    print('크기 합', sum(sizes.values()), '가장 큰 파일', big, sizes[big], '충전소', sum(len(d['stations']) for d in files.values()))
    for cat in CATS:
        print(cat, 'out', sum(p['cat'] == cat for d in files.values() for p in d['places']), {w: n for (c, w), n in stat.items() if c == cat})
