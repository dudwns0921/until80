import { describe, expect, it } from 'vitest';
import { adjust, left, start } from '../src/lib/session';

const MIN = 60_000;
const T0 = Date.parse('2026-12-30T10:00:00+09:00');

describe('session', () => {
  it('24분 시작 뒤 10분이 지나면 14분', () => {
    expect(left(start(T0, 24), T0 + 10 * MIN)).toBe(14);
  });
  it('충전기 값 20분으로 고치면 그때부터 20분이고 시작 시각은 그대로다', () => {
    const s = adjust(start(T0, 24), T0 + 10 * MIN, 20);
    expect(s).toEqual({ startedAt: T0, endsAt: T0 + 30 * MIN });
    expect(left(s, T0 + 10 * MIN)).toBe(20);
    expect(left(s, T0 + 15 * MIN)).toBe(15);
  });
  it('저장했다가 다시 읽어도 같은 값', () => {
    const s = start(T0, 24);
    expect(left(JSON.parse(JSON.stringify(s)), T0 + 10 * MIN)).toBe(left(s, T0 + 10 * MIN));
  });
  it('남은 시간을 부풀리지 않는다: 13분 59초는 13분', () => {
    expect(left(start(T0, 24), T0 + 10 * MIN + 1000)).toBe(13);
  });
  it('끝난 뒤에는 0분', () => {
    expect(left(start(T0, 24), T0 + 24 * MIN)).toBe(0);
    expect(left(start(T0, 24), T0 + 500 * MIN)).toBe(0);
  });
  it('자정을 넘겨도 맞다', () => {
    const night = Date.parse('2026-12-31T23:50:00+09:00');
    expect(left(start(night, 24), Date.parse('2027-01-01T00:04:00+09:00'))).toBe(10);
  });
  it('시계가 시작 전으로 돌아가도 처음 시간보다 늘지 않는다', () => {
    expect(left(start(T0, 24), T0 - 90 * MIN)).toBe(24);
  });
  it('시계가 돌아간 뒤 고치면 새 시계 기준으로 맞춘다', () => {
    const now = T0 - 90 * MIN;
    const s = adjust(start(T0, 24), now, 20);
    expect(left(s, now)).toBe(20);
    expect(left(s, now + 5 * MIN)).toBe(15);
    expect(s.startedAt).toBeLessThanOrEqual(s.endsAt);
  });
  it('급속충전구역 60분에서 자른다', () => {
    expect(left(start(T0, 90), T0)).toBe(60);
    expect(left(adjust(start(T0, 24), T0 + 50 * MIN, 20), T0 + 50 * MIN)).toBe(10);
  });
  it.each([-5, NaN, Infinity])('시간으로 쓸 수 없는 %s 는 거절한다', (m) => {
    expect(() => start(T0, m)).toThrow(RangeError);
    expect(() => adjust(start(T0, 24), T0, m)).toThrow(RangeError);
  });
});
