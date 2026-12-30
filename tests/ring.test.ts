import { expect, it } from 'vitest';
import { returnRadius, walkMinutes } from '../src/lib/engine';

it('원은 충전이 끝나 갈수록 줄고, 끝나기 2분 전에 차에 닿는다', () => {
  expect(returnRadius(24)).toBeCloseTo(1026.7, 0);
  expect(returnRadius(2)).toBe(0);
  expect(returnRadius(-5)).toBe(0);
});
it('원 안에 있으면 늘 여유 2분을 두고 돌아온다', () => {
  for (let left = 3; left <= 60; left++) expect(walkMinutes(returnRadius(left)) + 2).toBeLessThanOrEqual(left);
});
