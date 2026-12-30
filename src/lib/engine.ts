/** 계산은 모두 추정이다. 규칙은 plan.md "계산 규칙" 과 /basis 에 있다. */

export type ChargeInfo = { minutes: number; source: 'estimate' | 'typed' | 'vehicle'; capped: boolean };

/** 급속충전구역에 머물 수 있는 시간(분) */
export const LIMIT_MIN = 60;
/** 돌아와서 남겨 두는 여유(분) */
export const BUFFER_MIN = 2;

/** 직선거리를 걷는 거리로 바꾸는 배수. 다섯 지역 168쌍을 OSM 도보 경로와 견주니 가운데값이 1.44였다. 늦지 않게 조금 넉넉히 잡는다. */
const DETOUR = 1.5;
const WALK_M_PER_MIN = 70;
const EFFICIENCY = 0.9;
const SLOW_FROM_PCT = 80;
const SLOW_RATE = 0.4;

// 소수 계산 오차(예: 60.00000000001)로 1분이 더해지지 않게 한다.
const ceil = (n: number) => Math.max(0, Math.ceil(n - 1e-9));

export function walkMinutes(meters: number): number {
  if (!Number.isFinite(meters) || meters < 0) throw new RangeError(`meters: ${meters}`);
  return ceil((meters * DETOUR) / WALK_M_PER_MIN);
}

export function chargeMinutes(o: {
  capacityKwh: number;
  nowPct: number;
  targetPct: number;
  chargerKw: number;
  carMaxKw?: number;
}): ChargeInfo | { error: 'already-full' } {
  const { capacityKwh, nowPct, targetPct, chargerKw, carMaxKw = chargerKw } = o;
  for (const [name, v] of Object.entries({ capacityKwh, chargerKw, carMaxKw })) {
    if (!Number.isFinite(v) || v <= 0) throw new RangeError(`${name}: ${v}`);
  }
  for (const [name, v] of Object.entries({ nowPct, targetPct })) {
    if (!(v >= 0 && v <= 100)) throw new RangeError(`${name}: ${v}`);
  }
  if (targetPct <= nowPct) return { error: 'already-full' };

  const kw = Math.min(chargerKw, carMaxKw) * EFFICIENCY;
  const fastPct = Math.max(0, Math.min(targetPct, SLOW_FROM_PCT) - nowPct);
  const slowPct = targetPct - nowPct - fastPct;
  const hours = (capacityKwh / 100) * (fastPct / kw + slowPct / (kw * SLOW_RATE));
  const minutes = ceil(hours * 60);
  return { minutes: Math.min(minutes, LIMIT_MIN), source: 'estimate', capped: minutes > LIMIT_MIN };
}

/**
 * 충전이 left 분 남았을 때, 걸어서 돌아올 수 있는 가장 먼 직선거리(m).
 * 이 원이 충전이 끝나 갈수록 차로 줄어들고, 원이 나에게 닿는 때가 돌아설 때다.
 */
export function returnRadius(left: number): number {
  return Math.max(0, ((left - BUFFER_MIN) * WALK_M_PER_MIN) / DETOUR);
}

/**
 * spare 는 여유 2분을 빼지 않은 남는 시간이다. 모자란 시간("N분 늦어요")은 BUFFER_MIN - spare.
 * turnBackAfter 는 늦어도 돌아서야 하는 때(지금부터 분)이고, 갈 수 없는 거리면 음수일 수 있다.
 */
export function trip(m: number, stay: number, left: number): { fits: boolean; spare: number; turnBackAfter: number } {
  const walk = walkMinutes(m);
  const spare = left - (walk * 2 + stay);
  return { fits: spare >= BUFFER_MIN, spare, turnBackAfter: left - walk - BUFFER_MIN };
}
