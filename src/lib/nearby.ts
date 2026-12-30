/** [지역, 충전소, 이름, 주소, kW, 위도, 경도, 근처 AI 추천 수, 그중 가장 꾸준한 곳] */
export type Row = [string, string, string, string, number, number, number, number, string];
export type Hit = { row: Row; m: number };
type LL = { lat: number; lng: number };

/** 가까운 순서. 두 지역 파일에 함께 든 충전소는 추천이 많은 쪽만 남긴다. */
export function nearest(list: readonly Row[], at: LL, n: number): Hit[] {
  const kx = 111320 * Math.cos((at.lat * Math.PI) / 180);
  const best = new Map<string, Row>();
  for (const r of list) if ((best.get(r[1])?.[7] ?? 0) < r[7]) best.set(r[1], r);
  return [...best.values()]
    .map((row) => ({ row, m: Math.hypot((row[5] - at.lat) * 111000, (row[6] - at.lng) * kx) }))
    .sort((a, b) => a.m - b.m)
    .slice(0, n);
}
/** 가만히 있어도 GPS 는 몇 미터씩 튄다. 오차보다 적게 움직였으면 앞의 자리를 그대로 쓴다. */
export function steady(prev: LL | undefined, next: LL, accuracy: number, most = 25): LL {
  if (!prev) return next;
  const m = Math.hypot((next.lat - prev.lat) * 111000, (next.lng - prev.lng) * 111320 * Math.cos((next.lat * Math.PI) / 180));
  return m < Math.min(most, Math.max(8, accuracy / 2)) ? prev : next;
}
export const far = (m: number) => (m < 995 ? `${Math.max(10, Math.round(m / 10) * 10)}m` : `${(m / 1000).toFixed(1)}km`);
