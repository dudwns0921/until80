/** 차량 앱(aaos/)이 window.until80Car 로 넣어 주는 값. 차가 주지 않는 값은 없다. */
export type Live = { cap: number; now: number; target: number; left?: number; done?: boolean };

const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : undefined);

/** capKwh 와 pct 가 없으면 쓰지 않는다. leftMin 은 충전 중일 때만 믿는다. */
export function readLive(v: unknown): Live | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const cap = num(o.capKwh, 5, 300), pct = num(o.pct, 0, 100);
  if (cap === undefined || pct === undefined) return undefined;
  const now = Math.round(pct);
  const live: Live = { cap, now, target: now >= 80 ? 100 : 80 };
  if (o.state === 'full') return { ...live, done: true };
  const left = o.state === 'charging' ? num(o.leftMin, 1, 6000) : undefined;
  // 급속충전구역 1시간까지만 센다
  return left === undefined ? live : { ...live, left: Math.min(60, Math.floor(left)) };
}
