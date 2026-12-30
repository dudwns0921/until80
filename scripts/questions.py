"""받아 둔 GenRank 응답에서 질문 글을 뽑아 src/data/questions.json 에 둔다. build_data.py 다음에 돌린다."""
import glob, json, os
import fetch as F

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def walk(o, out):
    if isinstance(o, dict):
        q = o.get('question')
        if isinstance(q, dict) and q.get('slug'):
            out[q['slug']] = q
        for v in o.values():
            walk(v, out)
    elif isinstance(o, list):
        for v in o:
            walk(v, out)


def main():
    used = set()
    for f in glob.glob(os.path.join(ROOT, 'public', 'data', '*.json')):
        used |= {p['questionUrl'].rsplit('/', 1)[1] for p in json.load(open(f)).get('places', [])}
    seen = {}
    for f in glob.glob(os.path.join(F.CACHE, '*.json')):
        try:
            walk(json.load(open(f)), seen)
        except ValueError:
            continue
    got = {s: seen[s].get('text') or seen[s].get('question') or seen[s].get('prompt') for s in sorted(used & set(seen))}
    missing = sorted(used - {s for s, t in got.items() if t})
    json.dump(got, open(os.path.join(ROOT, 'src', 'data', 'questions.json'), 'w'), ensure_ascii=False, indent=0)
    print('질문', len(got), '글을 못 찾음', len(missing), missing[:5])


if __name__ == '__main__':
    main()
