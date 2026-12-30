#!/usr/bin/env python3
"""큰 원본(상가 350MB, 충전기 460MB)을 저장소에 두는 작은 표로 줄인다: scripts/data/shops.tsv.xz, stations.tsv.xz

달마다 또는 손으로: python3 scripts/fetch.py chargers shops && python3 scripts/slim.py
주간 작업은 이 표와 GenRank 답만으로 돈다.
"""
import glob, json, lzma, os, sys
from multiprocessing import Pool

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import brands as X
import match as M


def write_xz(path, rows):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    text = ''.join('\t'.join(str(c).replace('\t', ' ').replace('\n', ' ') for c in r) + '\n' for r in rows)
    with open(path + '.part', 'wb') as f:
        f.write(lzma.compress(text.encode(), preset=6))
    os.replace(path + '.part', path)
    return os.path.getsize(path)


def slim_shops():
    shops = M.load_raw()
    common = sorted(M.common_names(shops))  # 전국을 봐야 하므로 지역을 거르기 전에 센다
    regions = [r for r in M.load_regions() if any(x['published'] and x['key'] in ('places-cafes', 'places-dining') for x in r['leaves'])]
    keep = {k for k in {(s.sido, s.sgg) for s in shops} if any(M.in_region(r['slug'], r['name_ko'], r['level'], *k) for r in regions)}
    # 지역 밖은 브랜드 지점만 남긴다
    rows = sorted((s._replace(road=s.road.split()[-1] if s.road else '', lng=round(s.lng, 6), lat=round(s.lat, 6)) for s in shops if (s.sido, s.sgg) in keep or X.is_branch(s)),
                  key=lambda s: (s.sido, s.sgg, s.addr, s.name, s.branch, s.kind, s.lng, s.lat))
    if len(rows) < 300_000:
        sys.exit(f'상가가 너무 적습니다: {len(rows)}')
    return len(rows), write_xz(M.SHOPS, [('#common', c, n) for c, n in common] + rows)


def _ev(f):
    with open(f) as fh:
        items = json.load(fh)['items']['item']
    out = []
    for c in items:
        try:
            kw, la, ln = float(c['output'] or 0), float(c['lat']), float(c['lng'])
        except (ValueError, TypeError):
            continue
        if kw >= 50 and c['limitYn'] != 'Y' and c.get('delYn') != 'Y' and 32 < la < 40 and 124 < ln < 132:
            out.append((c['statId'], c['statNm'], c['addr'], la, ln, kw, c['parkingFree'] == 'Y'))
    return out


def slim_stations():
    by = {}
    with Pool(6) as p:
        for l in p.imap(_ev, sorted(glob.glob(os.path.join(M.CACHE, 'pub', 'ev-[0-9]*-[0-9]*.json')))):
            for i, n, a, la, ln, kw, free in l:
                s = by.setdefault(i, [i, n.strip(), a.strip(), round(la, 6), round(ln, 6), 0, int(free)])
                s[5] = max(s[5], int(kw))
    if len(by) < 5000:
        sys.exit(f'급속충전소가 너무 적습니다: {len(by)}')
    return len(by), write_xz(M.STATIONS, [by[k] for k in sorted(by)])


if __name__ == '__main__':
    print('상가', *slim_shops())
    print('급속충전소', *slim_stations())
