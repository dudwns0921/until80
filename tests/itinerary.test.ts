import { describe, expect, it } from 'vitest';
import { itinerary } from '../src/lib/itinerary';
import { adjust, start } from '../src/lib/session';
import type { Place } from '../src/lib/types';

const MIN = 60_000;
const T0 = Date.parse('2026-12-30T10:00:00+09:00');
const place = (o: Partial<Place> = {}): Place => ({
  id: 'p1', name: '이도커피', cat: 'cafe', lat: 0, lng: 0, ai: 3, menu: [{ name: '소금빵', ai: 1 }],
  best: { ai: 'Claude', weeks: 3, quote: '줄이 길고 4,500원이며 09:00에 연다' }, named: ['Claude'], sum: 3, by: [], of: [4, 4, 4, 4, 4, 4], fresh: false, addr: '', entityUrl: '', questionUrl: '', ...o,
});
const kst = (at: number) => new Date(at + 9 * 3_600_000).toISOString().slice(11, 16);
const times = (steps: { at: number; kind: string }[]) => steps.map((s) => `${s.kind} ${kst(s.at)}`);

describe('itinerary', () => {
  it('10:00 시작, 24분, 270m, 10분', () => {
    expect(times(itinerary(start(T0, 24), place(), 270, 10))).toEqual([
      'leave 10:00', 'arrive 10:06', 'turnback 10:16', 'car 10:22', 'done 10:24', 'limit 11:00',
    ]);
  });
  it('시간이 남으면 머문 뒤 돌아서고, 더 있어도 되는 시간을 알려 준다', () => {
    const steps = itinerary(start(T0, 40), place(), 270, 10);
    expect(times(steps)).toContain('turnback 10:16');
    expect(steps.find((s) => s.kind === 'turnback')!.text).toContain('16분');
  });
  it('시간이 모자라면 돌아서는 시각은 최종 한계를 넘지 않는다', () => {
    const steps = itinerary(start(T0, 20), place(), 270, 10);
    expect(times(steps)).toEqual(['leave 10:00', 'arrive 10:06', 'turnback 10:12', 'car 10:18', 'done 10:20', 'limit 11:00']);
    expect(steps[1].text).toContain('6분');
    expect(steps[1].text).not.toContain('10분');
  });
  it('가자마자 돌아서야 하면 다녀오는 일정을 만들지 않는다', () => {
    expect(times(itinerary(start(T0, 14), place(), 270, 10))).toEqual(['done 10:14', 'limit 11:00']);
  });
  it('충전기 값으로 고치면 끝과 한계가 따라 바뀐다', () => {
    const s = adjust(start(T0, 24), T0 + 2 * MIN, 20);
    expect(times(itinerary(s, place(), 270, 10))).toEqual(['leave 10:00', 'arrive 10:06', 'turnback 10:14', 'car 10:20', 'done 10:22', 'limit 11:00']);
  });
  it('저장된 값이 1시간을 넘어도 1시간 제한 안에 돌아온다', () => {
    const steps = itinerary({ startedAt: T0, endsAt: T0 + 90 * MIN }, place(), 270, 50);
    expect(times(steps)).toEqual(['leave 10:00', 'arrive 10:06', 'turnback 10:52', 'car 10:58', 'done 11:00', 'limit 11:00']);
  });
  it('자정을 넘겨도 시각이 차례대로다', () => {
    const steps = itinerary(start(Date.parse('2026-12-31T23:50:00+09:00'), 24), place(), 270, 10);
    expect(times(steps)).toEqual(['leave 23:50', 'arrive 23:56', 'turnback 00:06', 'car 00:12', 'done 00:14', 'limit 00:50']);
    expect(steps.map((s) => s.at)).toEqual(steps.map((s) => s.at).sort((a, b) => a - b));
  });
});

describe('직접 마친 단계', () => {
  it('일찍 도착하면 머물기와 돌아서기가 앞당겨진다', () => {
    const steps = itinerary(start(T0, 40), place(), 270, 10, { arrive: T0 + 3 * MIN });
    expect(times(steps)).toEqual(['leave 10:00', 'arrive 10:03', 'turnback 10:13', 'car 10:19', 'done 10:40', 'limit 11:00']);
  });
  it('일찍 돌아서면 그 시각부터 차까지 걷는다', () => {
    const steps = itinerary(start(T0, 40), place(), 270, 10, { arrive: T0 + 6 * MIN, turnback: T0 + 9 * MIN });
    expect(times(steps)).toEqual(['leave 10:00', 'arrive 10:06', 'turnback 10:09', 'car 10:15', 'done 10:40', 'limit 11:00']);
    expect(steps[2].text).toBe('차로 돌아섰어요');
    expect(steps[1].text).not.toContain('머물기');
  });
  it('차에 일찍 오면 그 시각을 쓴다', () => {
    const steps = itinerary(start(T0, 40), place(), 270, 10, { arrive: T0 + 6 * MIN, turnback: T0 + 9 * MIN, car: T0 + 13 * MIN });
    expect(times(steps)).toContain('car 10:13');
    expect(steps.find((s) => s.kind === 'car')!.text).toBe('차에 도착했어요');
  });
  it('충전 중에 다시 고르면 지금 출발한다', () => {
    const steps = itinerary(start(T0, 40), place(), 270, 10, { leave: T0 + 15 * MIN });
    expect(times(steps)).toEqual(['leave 10:15', 'arrive 10:21', 'turnback 10:31', 'car 10:37', 'done 10:40', 'limit 11:00']);
  });
  it('빠듯해서 다녀오는 일정이 없어도, 이미 갔다면 일정을 보여 준다', () => {
    expect(times(itinerary(start(T0, 14), place(), 270, 10, { arrive: T0 + 4 * MIN }))[0]).toBe('leave 10:00');
  });
});

describe('일정 문장', () => {
  const text = (p: Place) => itinerary(start(T0, 24), p, 270, 10).map((s) => s.text).join('\n');

  it('메뉴가 있으면 AI 답변에 나온 메뉴라고 밝힌다', () => {
    expect(text(place())).toContain('소금빵 · AI 답변에 나온 메뉴');
  });
  it.each([[[]], [[{ name: '', ai: 1 }, { name: '  ', ai: 1 }]]])('메뉴가 없으면(%o) 메뉴를 말하지 않는다', (menu) => {
    expect(text(place({ menu }))).not.toMatch(/메뉴|AI|undefined/);
  });
  it.each(['cafe', 'dining', 'visit'] as const)('%s: 자료에 없는 메뉴, 가격, 대기, 영업시간이 없다', (cat) => {
    const t = text(place({ cat }));
    expect(t).not.toMatch(/원|대기|줄|영업|\d{1,2}:\d{2}|\d시(?!간)|커피와|아메리카노|포장/);
    // 자료의 이름과 메뉴를 빼면 남는 숫자는 걷기와 머물기 분뿐이다
    const numbers = t.replaceAll('이도커피', '').replaceAll('소금빵', '').match(/\d+/g);
    expect(new Set(numbers)).toEqual(new Set(['6', '10', '1']));
  });
});
