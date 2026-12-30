import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BUFFER_MIN, walkMinutes } from './engine';
import { byFame, STAY } from './pick';
import { meta, region } from './regions';
import type { Place, Station } from './types';

/** 빌드할 때만 쓴다. 장소, 질문, 지역, 브랜드마다 따로 열리는 주소를 만든다. */
export type Stop = { region: string; station: Station; m: number };
export type Spot = { slug: string; place: Place; region: string; /** 가까운 급속충전소. 직선 540m 안에 없으면 빈 배열 */ stops: Stop[]; /** 가장 가까운 충전기에서 다녀오는 데 필요한 충전 시간(분) */ need?: number };

const clean = (s: string) => s.normalize('NFC').replace(/[^0-9A-Za-z가-힣-]+/g, '-').replace(/-{2,}/g, '-').replace(/^-|-$/g, '');
export const questionSlug = (p: Place) => p.questionUrl.slice(p.questionUrl.lastIndexOf('/') + 1);
const texts = JSON.parse(readFileSync(join(process.cwd(), 'src/data/questions.json'), 'utf8')) as Record<string, string>;
export const questionText = (slug: string) => texts[slug] ?? slug;
export const needMinutes = (m: number, cat: Place['cat']) => walkMinutes(m) * 2 + STAY[cat] + BUFFER_MIN;
/** 나눈 파일의 이름("부산광역시 2")에서 번호를 뗀다 */
export const plain = (name: string) => name.replace(/ \d+$/, '');

let made: { spots: Spot[]; brands: Map<string, Place> } | undefined;
function all() {
  if (made) return made;
  const spots = new Map<string, Spot>();
  const brands = new Map<string, Place>();
  for (const { slug, name } of meta.regions) {
    const r = region(slug);
    for (const p of r.places) {
      if (p.brand) { if (!brands.has(p.brand)) brands.set(p.brand, p); continue; }
      if (!spots.has(p.id)) spots.set(p.id, { slug: '', place: p, region: plain(name), stops: [] });
    }
    for (const s of r.stations) for (const n of s.near) spots.get(n.place)?.stops.push({ region: slug, station: s, m: n.m });
  }
  const used = new Set<string>();
  for (const x of spots.values()) {
    let s = clean(x.place.id);
    for (let i = 2; used.has(s); i++) s = `${clean(x.place.id)}-${i}`;
    used.add(s);
    x.slug = s;
    const seen = new Set<string>();
    x.stops = x.stops.sort((a, b) => a.m - b.m).filter((y) => !seen.has(y.station.name) && seen.add(y.station.name));
    if (x.stops[0]) x.need = needMinutes(x.stops[0].m, x.place.cat);
  }
  return (made = { spots: [...spots.values()].sort((a, b) => byFame(a.place, b.place)), brands });
}
export const spots = () => all().spots;
export const brands = () => [...all().brands].map(([name, place]) => ({ name, slug: clean(name), place })).sort((a, b) => b.place.sum - a.place.sum);

const group = (key: (s: Spot) => string) => { const m = new Map<string, Spot[]>(); for (const s of spots()) { const k = key(s); if (!m.has(k)) m.set(k, []); m.get(k)!.push(s); } return m; };
let qs: Map<string, Spot[]> | undefined; let rs: Map<string, Spot[]> | undefined;
/** 질문마다 추천된 곳. 장소는 가장 많이 나온 질문 하나에만 든다 */
export const questions = () => (qs ??= group((s) => questionSlug(s.place)));
export const byRegion = () => (rs ??= group((s) => s.region));
export const regionSlug = (name: string) => clean(name);

/** 화면에 싣는 발견. 숫자는 모두 자료에서 센다 */
export function facts() {
  const food = spots().filter((s) => s.place.cat === 'dining');
  const within = (min: number) => food.filter((s) => s.need !== undefined && s.need <= min).length;
  const every = spots().filter((s) => s.place.sum === s.place.of.reduce((a, b) => a + b, 0) && s.place.sum >= 20);
  const often = food.filter((s) => s.place.sum >= 18);
  const city = new Map<string, Spot[]>();
  for (const s of often) city.set(s.region, [...(city.get(s.region) ?? []), s]);
  const [topCity, topSpots] = [...city].sort((a, b) => b[1].length - a[1].length)[0];
  return { food: food.length, at: [20, 30, 35, 40, 50, 60].map((min) => ({ min, n: within(min) })), thirty: within(30), forty: within(40), every, often, topCity, topSpots, quick: food.filter((s) => s.need !== undefined && s.need <= 30) };
}
