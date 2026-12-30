import { describe, expect, it } from 'vitest';
import { chargeMinutes, trip, walkMinutes } from '../src/lib/engine';

describe('walkMinutes', () => {
  it.each([[540, 12], [270, 6], [0, 0], [1, 1], [700, 15], [1400, 30]])('%im 는 %i분', (m, min) => {
    expect(walkMinutes(m)).toBe(min);
  });
  it.each([-1, NaN, Infinity])('거리로 쓸 수 없는 %s 는 거절한다', (m) => {
    expect(() => walkMinutes(m)).toThrow(RangeError);
  });
});

describe('chargeMinutes', () => {
  const car = { capacityKwh: 77.4, nowPct: 34, targetPct: 80, chargerKw: 100 };

  it('77.4kWh 34→80% 100kW 는 24분', () => {
    expect(chargeMinutes(car)).toEqual({ minutes: 24, source: 'estimate', capped: false });
  });
  it.each([[80, 80], [90, 80], [50, 40], [100, 100]])('%i→%i 는 already-full', (nowPct, targetPct) => {
    expect(chargeMinutes({ ...car, nowPct, targetPct })).toEqual({ error: 'already-full' });
  });
  it('60분을 넘으면 60분으로 자르고 표시한다', () => {
    expect(chargeMinutes({ ...car, nowPct: 0, chargerKw: 50 })).toEqual({ minutes: 60, source: 'estimate', capped: true });
  });
  it('딱 60분은 자른 것이 아니다', () => {
    // 90kWh 의 50% = 45kWh, 50kW x 0.9 = 45kW
    expect(chargeMinutes({ capacityKwh: 90, nowPct: 30, targetPct: 80, chargerKw: 50 })).toMatchObject({ minutes: 60, capped: false });
  });
  it('차의 최대 출력이 더 낮을 때만 그 값을 쓴다', () => {
    const at100 = chargeMinutes(car);
    expect(chargeMinutes({ ...car, chargerKw: 350, carMaxKw: 100 })).toEqual(at100);
    expect(chargeMinutes({ ...car, carMaxKw: 250 })).toEqual(at100);
  });
  it('80% 넘는 몫은 출력 x 0.4 로 계산한다', () => {
    // 100kWh, 100kW: 60→80 은 20/90h = 13.33분, 80→90 은 10/36h = 16.67분
    expect(chargeMinutes({ capacityKwh: 100, nowPct: 60, targetPct: 90, chargerKw: 100 })).toMatchObject({ minutes: 30 });
  });
  it('이미 80%를 넘었어도 목표가 더 높으면 느린 몫만 센다', () => {
    expect(chargeMinutes({ capacityKwh: 100, nowPct: 85, targetPct: 95, chargerKw: 100 })).toMatchObject({ minutes: 17 });
  });
  it.each([{ chargerKw: 0 }, { capacityKwh: NaN }, { carMaxKw: 0 }, { nowPct: -1 }, { targetPct: 101 }])('잘못된 값 %o 은 거절한다', (bad) => {
    expect(() => chargeMinutes({ ...car, ...bad })).toThrow(RangeError);
  });
});

describe('trip', () => {
  it('270m, 10분, 25분', () => {
    expect(trip(270, 10, 25)).toEqual({ fits: true, spare: 3, turnBackAfter: 17 });
  });
  it('540m 는 25분 안에 못 다녀온다', () => {
    expect(trip(540, 10, 25)).toMatchObject({ fits: false, spare: -9 });
  });
  it('여유 2분이 딱 남으면 되고 1분이면 안 된다', () => {
    expect(trip(270, 10, 24)).toMatchObject({ fits: true, spare: 2 });
    expect(trip(270, 10, 23)).toMatchObject({ fits: false, spare: 1 });
  });
});
