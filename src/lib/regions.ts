import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { byFame, freshNear } from './pick';
import type { Row } from './nearby';
import type { Meta, Region } from './types';

/** 빌드할 때만 쓴다. */
const root = process.cwd();
export const meta = JSON.parse(readFileSync(join(root, 'src/data/meta.json'), 'utf8')) as Meta;
const cache = new Map<string, Region>();
export function region(slug: string): Region {
  let r = cache.get(slug);
  if (!r) cache.set(slug, (r = JSON.parse(readFileSync(join(root, 'public/data', `${slug}.json`), 'utf8')) as Region));
  return r;
}

/** 충전소 찾기용 목록 */
let made: { names: Record<string, string>; list: Row[] } | undefined;
export function index() {
  return (made ??= {
    names: Object.fromEntries(meta.regions.map((r) => [r.slug, r.name])),
    list: meta.regions.flatMap(({ slug }) => {
      const byId = new Map(region(slug).places.map((p) => [p.id, p]));
      return region(slug).stations.filter((s) => s.near.length).map((s): Row => {
        // AI 가 가장 많이 추천한 곳, 같으면 가까운 곳. 충전소마다 다른 이름이 보이게 한다.
        const top = [...s.near].sort((a, b) => a.m - b.m).map((n) => byId.get(n.place)!).reduce((a, p) => (byFame(a, p) > 0 ? p : a));
        const fresh = freshNear(region(slug), s).sort(byFame);
        return [slug, s.id, s.name, s.addr, s.kw, s.lat, s.lng, s.near.length, top.name, top.questionUrl.slice(top.questionUrl.lastIndexOf('/') + 1), fresh.length, fresh[0]?.id ?? '', fresh[0]?.name ?? ''];
      });
    }),
  });
}
