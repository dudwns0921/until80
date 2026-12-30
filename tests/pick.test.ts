import { expect, it } from 'vitest';
import { choices, freshNear, reach, topCat } from '../src/lib/pick';
import { addNote, parse, toggleFav } from '../src/lib/store';
import type { Place, Region } from '../src/lib/types';
import { esc, genrank, kakaoWalk, subject } from '../src/lib/words';

const place = (id: string, weeks: number, sum: number, o: Partial<Place> = {}): Place => ({ id, name: id, cat: 'cafe', lat: 0, lng: 0, ai: 1, menu: [], best: { ai: 'Claude', weeks, quote: '' }, named: ['Claude'], sum, by: [], of: [4, 4, 4, 4, 4, 4], fresh: false, addr: '', entityUrl: '', questionUrl: '', ...o });
const station = { id: 's', name: 's', addr: '', lat: 0, lng: 0, kw: 100, free: false, near: [{ place: 'close', m: 118 }, { place: 'mid', m: 264 }, { place: 'far', m: 497 }, { place: 'rice', m: 100 }] };
const region: Region = { slug: 'x', name: 'x', week: '2026-12-27', stations: [station], places: [place('close', 2, 2), place('mid', 3, 6, { fresh: true }), place('far', 4, 4), place('rice', 4, 9, { cat: 'dining' }), place('away', 4, 9, { fresh: true })] };

it('5분 이상 남는 곳이 먼저고, 그 안에서 많이 추천된 곳이 먼저다', () => {
  expect(choices(region, station, 'cafe', 24).map((c) => [c.place.id, c.fits, c.spare, c.short])).toEqual([['close', true, 8, 0], ['mid', true, 2, 0], ['far', false, -8, 10]]);
  expect(choices(region, station, 'cafe', 33).find((c) => c.place.id === 'far')?.fits).toBe(false);
  expect(choices(region, station, 'cafe', 34).map((c) => [c.place.id, c.fits])).toEqual([['mid', true], ['close', true], ['far', true]]);
  // mid 는 26분이면 4분, 27분이면 5분 남는다
  expect([26, 27].map((m) => choices(region, station, 'cafe', m)[0].place.id)).toEqual(['close', 'mid']);
});
it('갈 곳이 없으면 가장 덜 모자란 곳이 먼저다', () => {
  const c = choices(region, station, 'cafe', 15);
  expect(c.every((x) => !x.fits)).toBe(true);
  expect([c[0].place.id, c[0].short]).toEqual(['close', 3]);
});
it('가 본 곳은 빼고, 새로 나온 곳은 이 충전소 둘레만 센다', () => {
  expect(choices(region, station, 'cafe', 24, ['mid'])[0].place.id).toBe('close');
  expect(freshNear(region, station).map((p) => p.id)).toEqual(['mid']);
});
it('말한 AI 가 많은 곳이 먼저고, 그런 곳이 든 종류를 먼저 보인다', () => {
  const r = { ...region, places: region.places.map((p) => (p.id === 'close' ? { ...p, named: ['Claude', 'Gemini'] } : p)) };
  expect(choices(r, station, 'cafe', 24)[0].place.id).toBe('close');
  expect(topCat(r, station, 40)).toBe('cafe');
  expect(topCat(region, station, 40)).toBe('dining');
  // 식사할 시간이 안 되면 다녀올 수 있는 카페가 먼저다
  expect(topCat(region, station, 24)).toBe('cafe');
});
it('AI 두 곳이 말한 동네 가게, 브랜드 매장, AI 한 곳만 말한 가게 순이다', () => {
  const two = { named: ['Claude', 'Gemini'] }, six = { brand: '투썸', named: ['a', 'b', 'c', 'd', 'e', 'f'] };
  const r = { ...region, places: region.places.map((p) => ({ ...p, ...(p.id === 'mid' ? two : p.id === 'far' ? six : {}) })) };
  expect(choices(r, station, 'cafe', 40).map((c) => c.place.id)).toEqual(['mid', 'far', 'close']);
});
it('원 안의 곳은 모두 다녀올 수 있다', () => {
  for (let m = 5; m <= 60; m++) for (const c of choices(region, station, 'cafe', m)) if (c.m <= reach('cafe', m)) expect(c.fits).toBe(true);
  expect(reach('cafe', 12)).toBe(0);
});
it('깨진 저장값은 버리고, 맞는 것만 읽는다', () => {
  for (const x of [null, '', '{', '[]', '3', '{"favs":3,"visited":[1],"car":{"cap":-1}}']) expect(parse(x)).toEqual({ favs: [], visited: [], notes: [] });
  const f = { region: 'r', station: 's', name: 'n', seenWeek: '2026-12-20' };
  const s = toggleFav(parse(null), f);
  expect(parse(JSON.stringify(s)).favs).toEqual([f]);
  expect(toggleFav(s, f).favs).toEqual([]);
});
it('직접 고른 충전소만 기억하고, 예전 방식의 기록은 읽지 않는다', () => {
  const at = { region: 'jeonju', station: 'CV003009' };
  expect(parse(JSON.stringify({ last: at }))).toEqual({ favs: [], visited: [], notes: [] });
  expect(parse(JSON.stringify({ chosen: at })).chosen).toEqual(at);
});
it('다녀오면 가 본 곳이 되고, 빈 한 줄은 남기지 않는다', () => {
  const n = { place: 'p', name: 'p', station: 's', text: ' ' };
  expect(addNote(parse(null), n)).toMatchObject({ visited: ['p'], notes: [] });
  expect(addNote(addNote(parse(null), n), { ...n, text: ' 창가가 조용 ' })).toMatchObject({ visited: ['p'], notes: [{ text: '창가가 조용' }] });
});
it('조사, 이스케이프, 링크', () => {
  expect(['ChatGPT', 'Claude', '구글 AI 개요', '네이버 AI탭', '네이버 AI 브리핑'].map(subject)).toEqual(['ChatGPT가', 'Claude가', '구글 AI 개요가', '네이버 AI탭이', '네이버 AI 브리핑이']);
  expect(esc('<img src="x" onerror=\'a\'>')).not.toMatch(/[<>"']/);
  expect(genrank('javascript:alert(1)')).toBe('https://www.genrank.com/ko-kr');
  expect(kakaoWalk({ name: '한옥/마을,(2)', lat: 1, lng: 2 }, { name: 'b', lat: 3, lng: 4 })).toBe('https://map.kakao.com/link/by/walk/%ED%95%9C%EC%98%A5%20%EB%A7%88%EC%9D%84%20(2),1,2/b,3,4');
});
