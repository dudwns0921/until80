import { expect, it } from 'vitest';
import { readLive } from '../src/lib/live';

it('충전 중일 때만 차가 알려 준 남은 시간을 쓴다', () => {
  const v = { capKwh: 77.4, pct: 34.4, leftMin: 22.9 };
  expect(readLive({ ...v, state: 'idle' })).toEqual({ cap: 77.4, now: 34, target: 80 });
  expect(readLive({ ...v, state: 'charging' })).toEqual({ cap: 77.4, now: 34, target: 80, left: 22 });
  expect(readLive({ ...v, state: 'charging', leftMin: 200 })?.left).toBe(60);
  expect(readLive({ ...v, state: 'charging', leftMin: 0 })).toEqual({ cap: 77.4, now: 34, target: 80 });
});
it('80% 를 넘었으면 100% 까지로 보고, 다 차면 끝난 것으로 본다', () => {
  expect(readLive({ capKwh: 77.4, pct: 85, state: 'idle' })?.target).toBe(100);
  expect(readLive({ capKwh: 77.4, pct: 100, state: 'full' })?.done).toBe(true);
});
it('차가 값을 주지 않거나 이상하면 쓰지 않는다', () => {
  for (const x of [null, 3, {}, { capKwh: 0, pct: 30 }, { capKwh: 77, pct: NaN }, { capKwh: '77', pct: 30 }]) expect(readLive(x)).toBeUndefined();
});
