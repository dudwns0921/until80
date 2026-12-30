import { expect, it } from 'vitest';
import { far, nearest, steady, weekly, type Row } from '../src/lib/nearby';

const row = (region: string, id: string, lat: number, n: number, fresh = 0): Row => [region, id, id, '', 50, lat, 127, n, 'x', 'q', fresh, fresh ? 'p' : '', fresh ? 'P' : ''];
it('가까운 순서로 주고, 겹친 충전소는 추천이 많은 지역 것만 남긴다', () => {
  const list = [row('a', 'far', 37.02, 3), row('a', 'two', 37.001, 2), row('b', 'two', 37.001, 8), row('a', 'one', 37, 1)];
  const h = nearest(list, { lat: 37, lng: 127 }, 2);
  expect(h.map((x) => [x.row[0], x.row[1], Math.round(x.m)])).toEqual([['a', 'one', 0], ['b', 'two', 111]]);
});
it('이번 주 새로 나온 곳은 단골 충전소부터, 없으면 가까운 곳부터 찾는다', () => {
  const at = { lat: 37, lng: 127 };
  const list = [row('a', 'one', 37, 1), row('a', 'two', 37.001, 2, 1), row('a', 'far', 38, 3, 2)];
  expect(weekly(list, at, ['far'])).toMatchObject({ row: list[2], fav: true });
  expect(weekly(list, at, ['one'])).toMatchObject({ row: list[1], fav: false });
  expect(weekly([list[0], list[2]], at, [])).toBeUndefined();
});
it('거리 표기', () => expect([3, 284, 996, 12340].map(far)).toEqual(['10m', '280m', '1.0km', '12.3km']));
it('GPS 가 조금 튀면 앞의 자리를 지키고, 정말 걸으면 따라간다', () => {
  const a = { lat: 37, lng: 127 };
  const by = (m: number) => ({ lat: 37 + m / 111000, lng: 127 });
  expect(steady(a, by(6), 5)).toBe(a);
  expect(steady(a, by(15), 40)).toBe(a);
  expect(steady(a, by(26), 500)).toEqual(by(26));
  expect(steady(a, by(9), 5)).toEqual(by(9));
  // 기준은 마지막으로 찍은 자리라서, 천천히 걸어도 결국 따라간다
  let at = a;
  for (let m = 0; m <= 100; m += 2) at = steady(at, by(m), 10);
  expect((at.lat - 37) * 111000).toBeGreaterThan(90);
});
