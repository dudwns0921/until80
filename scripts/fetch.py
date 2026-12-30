#!/usr/bin/env python3
"""원본 자료를 저장소 밖 캐시에 받는다. 받은 내용은 자료로만 다룬다.

사용: python3 scripts/fetch.py            새 주가 나왔을 때만 답변(과 필요하면 지난주)을 받는다. 새 주가 없으면 한 번만 묻고 끝난다
      python3 scripts/fetch.py answers prev chargers shops   단계를 골라 받는다. 충전기와 상가는 달마다 또는 손으로
  --only cafe,dining,visit,brand      받을 분야
  --force                      캐시가 이번 주 것이어도 다시 받는다
환경: GENRANK_API_KEY (늘), DATA_GO_KR_KEY (chargers 만). 없으면 ~/.config/genrank/.env
      UNTIL80_CACHE (기본 ~/.cache/genrank). GITHUB_OUTPUT 이 있으면 new=true 또는 new=false 를 적는다
"""
import argparse, datetime, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

CACHE = os.path.expanduser(os.environ.get('UNTIL80_CACHE', '~/.cache/genrank'))
PUB = os.path.join(CACHE, 'pub')
GENRANK = 'https://www.genrank.com/api/v2'
EV = 'https://apis.data.go.kr/B552584/EvCharger/getChargerInfo'
SHOP_PK = '15083033'
# 지역 질문 묶음. 식당은 전체 질문과 음식 갈래별 질문을 함께 읽는다
LEAF = {'cafe': ['places-cafes'],
        'dining': ['places-dining', 'places-dining-korean', 'places-dining-chinese', 'places-dining-japanese', 'places-dining-western']}
# 가 볼 만한 곳은 지역 질문이 없어 전국 질문을 쓴다
VISIT = ['cultural-best-general-8', 'cultural-best-general-9', 'educational-attractions-families-ko', 'cultural-landmarks-must-see-destinations-ko',
         'entertainment-best-general-10', 'entertainment-best-general-14', 'entertainment-best-general-13', 'shopping-best-general-3', 'shopping-best-general-2',
         'shopping-best-general-4', 'shopping-districts-popular-visitors-ko', 'travel-attractions-best-general', 'attractions-families-ko',
         'travel-attractions-best-general-4', 'travel-attractions-best-general-3', 'travel-attractions-best-general-2', 'landmarks-must-see-travelers-ko',
         'travel-unesco-best-general', 'travel-best-general']
# 전국에 지점이 있는 브랜드를 묻는 질문. 창업 · 치킨 · 피자 · 족발 · 무한리필 질문은 배달 위주이거나 오래 머물러 묻지 않는다
BRAND = ['cafes-best-general', 'cafes-best-general-2', 'cafes-best-general-3', 'cafes-best-general-5', 'cafes-transactional-general',
         'restaurant-brands-best-general-3', 'restaurant-brands-best-general-4', 'restaurant-brands-best-general-6', 'restaurant-brands-best-general-8',
         'lunch-box-franchises', 'pork-cutlet-restaurant-franchises', 'korean-dining-franchises', 'japanese-dining-conveyor-sushi', 'western-dining-family-restaurants']
NATIONAL = {'visit': VISIT, 'brand': BRAND}
# 전남과 광주는 2026년 통합 뒤 12 하나로 온다. 옛 코드 29, 46 은 0건이다.
ZCODES = ['11', '12', '26', '27', '28', '30', '31', '36', '41', '43', '44', '47', '48', '50', '51', '52']
BATCH = 25


def secret(name):
    if os.environ.get(name):
        return os.environ[name]
    try:
        with open(os.path.expanduser('~/.config/genrank/.env')) as f:
            for line in f:
                k, _, v = line.strip().removeprefix('export ').partition('=')
                if k == name:
                    return v.strip().strip('"\'')
    except FileNotFoundError:
        pass
    sys.exit(f'{name} 이 없습니다')


def get(url, headers=None, tries=3, timeout=55):
    """본문을 돌려준다. 오류 글에는 주소를 넣지 않는다(공공데이터 키가 주소에 들어간다)."""
    for n in range(tries):
        wait = False
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers or {}), timeout=timeout) as r:
                return r.read(), r.headers
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or n == tries - 1:
                raise SystemExit(f'HTTP {e.code} ({urllib.parse.urlsplit(url).path})') from None
            wait = e.code == 429  # 분당 한도
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            if n == tries - 1:
                raise SystemExit(f'연결 실패 {type(e).__name__} ({urllib.parse.urlsplit(url).path})') from None
        time.sleep(25 if wait else 5 * (n + 1))


def genrank(path):
    return get(GENRANK + path, {'Authorization': 'Bearer ' + secret('GENRANK_API_KEY'), 'User-Agent': 'until80-data/1.0'})


def save(path, body):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + '.part', 'wb') as f:
        f.write(body)
    os.replace(path + '.part', path)


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATE = os.path.join(ROOT, 'src', 'data', 'prev.json')


def read_json(path):
    try:
        with open(path) as f:
            return json.load(f)
    except FileNotFoundError:
        return None


def week_before(week):
    return (datetime.date.fromisoformat(week) - datetime.timedelta(days=7)).isoformat()


def prev_file(week, slug):
    return os.path.join(CACHE, f'w{week[5:7]}{week[8:]}-{slug}.json')


def latest_week():
    body, _ = genrank('/runs?language=ko&scope=regional')
    done = [r['week_start'] for r in json.loads(body)['runs'] if r['status'] == 'completed']
    if not done:
        sys.exit('끝난 지역 측정이 없습니다')
    return max(done)


def published(regions, leaf):
    return [r['slug'] for r in regions if any(x['key'] == leaf and x['published'] for x in r['leaves'])]


def fetch_answers(cats, force, week=None):
    week = week or latest_week()
    body, _ = genrank('/regions?language=ko')
    save(os.path.join(CACHE, 'regions.json'), body)
    regions = json.loads(body)['regions']
    for leaf, slugs in question_sets(regions, cats):
        for i in range(0, len(slugs), BATCH):
            out = os.path.join(CACHE, f'b-{leaf}-{i}.json')
            want = slugs[i:i + BATCH]
            if not force and (old := read_json(out)) and [x['question']['slug'] for x in old['results']] == want and all(x['week_start'] == week for x in old['results']):
                print(out, '그대로')
                continue
            body, h = genrank('/questions/results?language=ko&slugs=' + urllib.parse.quote(','.join(want)))
            results = json.loads(body)['results']
            if old := {x['week_start'] for x in results} - {week}:
                sys.exit(f'{leaf} 답의 주가 {week} 이 아닙니다: {sorted(old)}')
            if len(results) != len(want):
                sys.exit(f'{leaf} 질문 {len(want)}개 가운데 {len(results)}개만 왔습니다')
            save(out, body)
            print(out, f'질문 {len(want)}', '오늘 남은 한도', h.get('x-quota-remaining'), flush=True)
        # 지역이 줄었을 때 지난 묶음이 섞이지 않게 한다
        for name in os.listdir(CACHE):
            m = re.fullmatch(rf'b-{leaf}-(\d+)\.json', name)
            if m and int(m[1]) >= len(slugs):
                os.remove(os.path.join(CACHE, name))


def question_sets(regions, cats):
    """(묶음 이름, 질문 slug 목록)"""
    for cat in cats:
        if cat in NATIONAL:
            yield cat, NATIONAL[cat]
        else:
            for leaf in LEAF[cat]:
                yield leaf, [f'{leaf}--{s}' for s in published(regions, leaf)]


def fetch_prev(cats, force, week=None):
    """지난주 답을 질문마다 하나씩 받는다. 묶음 주소는 week 를 조용히 무시하므로 쓰지 않는다.

    지난 실행이 남긴 src/data/prev.json 으로 지난주를 알 수 있으면 받지 않는다."""
    week = week or latest_week()
    before = week_before(week)
    st = read_json(STATE)
    if st and not force and ((st['week'] == week and st['prevWeek'] == before) or st['week'] == before):
        print('지난주 장소는 prev.json 에 있음', before)
        return
    regions = read_json(os.path.join(CACHE, 'regions.json'))['regions']
    slugs = [s for _, l in question_sets(regions, [c for c in cats if c != 'brand']) for s in l]  # 브랜드는 지난주와 견주지 않는다
    asked = 0
    for slug in slugs:
        out = prev_file(before, slug)
        if (d := read_json(out)) and d['week_start'] == before:
            continue
        body, h = genrank(f'/questions/{urllib.parse.quote(slug)}/results?week={before}&language=ko')
        if json.loads(body)['week_start'] != before:
            sys.exit(f'{slug}: {before} 을 물었는데 다른 주가 왔습니다')
        save(out, body)
        asked += 1
        if asked % 20 == 0:
            print('지난주', asked, '남은 한도', h.get('x-quota-remaining'), flush=True)
        time.sleep(2.2)  # 분당 30번 한도
    print('지난주', before, f'새로 받음 {asked}, 모두 {len(slugs)}')


def tell_ci(new):
    if path := os.environ.get('GITHUB_OUTPUT'):
        with open(path, 'a') as f:
            f.write(f'new={"true" if new else "false"}\n')


def fetch_new_week(cats, force):
    week = latest_week()
    meta = read_json(os.path.join(ROOT, 'src', 'data', 'meta.json'))
    if meta and meta['week'] == week and not force:
        print('no new week', week)
        return tell_ci(False)
    fetch_answers(cats, force, week)
    fetch_prev(cats, False, week)
    tell_ci(True)


def fetch_chargers():
    key = secret('DATA_GO_KR_KEY')
    size = 9999

    def page(z, p):
        q = urllib.parse.urlencode({'serviceKey': key, 'zcode': z, 'pageNo': p, 'numOfRows': size, 'dataType': 'JSON'})
        for n in range(3):
            body, _ = get(f'{EV}?{q}')
            try:
                d = json.loads(body)
                if d.get('resultCode') == '00':
                    break
            except ValueError:
                pass
            time.sleep(3)
        else:
            sys.exit(f'충전기 응답이 이상합니다: 지역 {z} {p}쪽')
        save(os.path.join(PUB, f'ev-{z}-{p}.json'), body)
        return d['totalCount']

    with ThreadPoolExecutor(6) as ex:
        totals = dict(zip(ZCODES, ex.map(lambda z: page(z, 1), ZCODES)))
        rest = [(z, p) for z, t in totals.items() for p in range(2, -(-t // size) + 1)]
        list(ex.map(lambda a: page(*a), rest))
    keep = {f'ev-{z}-{p}.json' for z, p in rest} | {f'ev-{z}-1.json' for z in ZCODES}
    for name in os.listdir(PUB):
        if re.fullmatch(r'ev-\d+-\d+\.json', name) and name not in keep:
            os.remove(os.path.join(PUB, name))
    print('충전기', sum(totals.values()), totals)


def fetch_shops(force):
    """소상공인시장진흥공단 상가(상권)정보. 분기마다 바뀌고 약 350MB 라 새 파일일 때만 받는다."""
    page, _ = get(f'https://www.data.go.kr/data/{SHOP_PK}/fileData.do')
    m = re.search(r"fn_fileDataDown\('%s',\s*'(uddi:[0-9a-f-]+)'" % SHOP_PK, page.decode('utf-8', 'replace'))
    if not m:
        sys.exit('상가 파일 주소를 찾지 못했습니다')
    q = urllib.parse.urlencode({'publicDataPk': SHOP_PK, 'publicDataDetailPk': m[1], 'fileDetailSn': 1})
    body, _ = get('https://www.data.go.kr/tcs/dss/selectFileDataDownload.do?' + q)
    info = json.loads(body)
    file_id = info.get('atchFileId') or ''
    if not re.fullmatch(r'FILE_\d+', file_id):
        sys.exit('상가 파일 번호를 찾지 못했습니다')
    out, mark = os.path.join(PUB, 'shops', 'shops.zip'), os.path.join(PUB, 'shops', 'file-id.txt')
    if not force and os.path.exists(out) and os.path.exists(mark) and open(mark).read() == file_id:
        print('상가 파일 그대로', file_id)
        return
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with urllib.request.urlopen(f'https://www.data.go.kr/cmm/cmm/fileDownload.do?atchFileId={file_id}&fileDetailSn=1', timeout=60) as r, open(out + '.part', 'wb') as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)
    import zipfile
    if not zipfile.is_zipfile(out + '.part'):
        sys.exit('상가 파일이 zip 이 아닙니다')
    os.replace(out + '.part', out)
    with open(mark, 'w') as f:
        f.write(file_id)
    print('상가 파일 받음', file_id, os.path.getsize(out))


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('steps', nargs='*', help='week answers prev chargers shops')
    ap.add_argument('--only', default='cafe,dining,visit,brand')
    ap.add_argument('--force', action='store_true')
    a = ap.parse_args()
    cats = a.only.split(',')
    if bad := set(a.steps) - {'week', 'answers', 'prev', 'chargers', 'shops'}:
        ap.error(f'모르는 단계: {bad}')
    if not a.steps:
        fetch_new_week(cats, a.force)
    if 'week' in a.steps:
        print(latest_week())
    if 'answers' in a.steps:
        fetch_answers(cats, a.force)
    if 'prev' in a.steps:
        fetch_prev(cats, a.force)
    if 'chargers' in a.steps:
        fetch_chargers()
    if 'shops' in a.steps:
        fetch_shops(a.force)
