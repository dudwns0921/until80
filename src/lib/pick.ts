import { BUFFER_MIN, returnRadius, trip, walkMinutes } from './engine';
import type { Place, Region, Station } from './types';

export type Cat = Place['cat'];
export type Near = { place: Place; m: number };
export type Choice = Near & { walk: number; stay: number; spare: number; fits: boolean; short: number };

export const STAY: Record<Cat, number> = { cafe: 10, dining: 25, visit: 20 };
export const CAT_NAME: Record<Cat, string> = { cafe: '카페', dining: '식당', visit: '가볼 곳' };
export const CATS = Object.keys(STAY) as Cat[];
/** 첫 화면의 예시. 성수동 연무장길의 50kW 충전기에서 77.4kWh 차를 34%에서 80%까지 */
export const EXAMPLE = { region: 'seoul-seongdong', station: 'HE240091', cap: 77.4, now: 34, target: 80, minutes: 48 };
/** 걷는 시간은 추정이라, 이만큼(분) 남지 않는 곳은 갈 수 있어도 뒤로 보낸다 */
export const ROOMY_MIN = 5;
const roomy = (c: Choice) => Number(c.spare >= ROOMY_MIN);
/** AI 두 곳 이상이 말한 동네 가게, AI 가 많이 꼽은 브랜드의 매장, AI 한 곳만 말한 동네 가게 순 */
const tier = (p: Place) => (p.brand ? 1 : p.named.length >= 2 ? 0 : 2);
/** 물은 횟수 가운데 나온 비율. 물은 횟수가 적은 새 질문이 우연히 앞서지 않게 6번 더 묻고 안 나온 셈 친다. */
const rate = (p: Place) => p.sum / (p.of.reduce((a, b) => a + b, 0) + 6);
/** 많이 추천된 순서: 위의 순, AI 에게 물은 횟수 가운데 나온 비율 */
export const byFame = (a: Place, b: Place) => tier(a) - tier(b) || rate(b) - rate(a);

/**
 * 5분 이상 남기고 돌아오는 곳이 먼저이고, 그 안에서 AI 가 많이 추천한 순, 같으면 가까운 순.
 * 갈 수 없는 곳은 모자란 시간이 적은 순으로 뒤에 둔다.
 */
export function choices(region: Region, station: Station, cat: Cat, minutes: number, visited: readonly string[] = []): Choice[] {
  const byId = new Map(region.places.map((p) => [p.id, p]));
  return station.near
    .flatMap(({ place: id, m }) => {
      const place = byId.get(id);
      if (!place || place.cat !== cat || visited.includes(id)) return [];
      const stay = STAY[cat];
      const { fits, spare } = trip(m, stay, minutes);
      return [{ place, m, stay, walk: walkMinutes(m), spare, fits, short: Math.max(0, BUFFER_MIN - spare) }];
    })
    .sort(
      (a, b) =>
        Number(b.fits) - Number(a.fits) ||
        (a.fits ? roomy(b) - roomy(a) || byFame(a.place, b.place) || a.m - b.m : a.short - b.short || a.m - b.m),
    );
}

/** 처음 보일 종류: 여유 있게 다녀올 수 있는 곳 가운데 AI 가 가장 많이 추천한 곳이 든 종류 */
export function topCat(region: Region, station: Station, minutes: number, visited: readonly string[] = []): Cat {
  const tops = CATS.flatMap((cat) => choices(region, station, cat, minutes, visited).slice(0, 1).map((c) => ({ cat, c })));
  tops.sort((a, b) => Number(b.c.fits) - Number(a.c.fits) || (a.c.fits ? roomy(b.c) - roomy(a.c) || byFame(a.c.place, b.c.place) : a.c.short - b.c.short));
  return tops[0]?.cat ?? 'cafe';
}

/** 이 충전소 둘레에서 지난주에는 어느 AI 도 말하지 않은 곳 */
export function freshNear(region: Region, station: Station): Place[] {
  const ids = new Set(station.near.map((n) => n.place));
  return region.places.filter((p) => p.fresh && ids.has(p.id));
}

/** 다녀올 수 있는 거리의 한계(직선 m). 없으면 0 */
export function reach(cat: Cat, minutes: number): number {
  const walk = Math.floor((minutes - BUFFER_MIN - STAY[cat]) / 2);
  return walk > 0 ? returnRadius(walk + BUFFER_MIN) : 0;
}
