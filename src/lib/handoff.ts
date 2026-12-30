import { LIMIT_MIN } from './engine';

export type GoState = { region: string; station: string; place?: string; minutes: number; stay: number };

// 주소에서 온 값은 믿지 않는다. region 은 파일 경로에 쓰이므로 점과 빗금을 막는다.
const REGION = /^[a-z0-9][a-z0-9-]{0,63}$/;
const ID = /^[\p{L}\p{N}][\p{L}\p{M}\p{N}._~:-]{0,127}$/u;
const MINUTES = /^[1-9][0-9]?$/;
const MAX_LENGTH = 4096;
const KEYS = new Set(['r', 's', 'p', 'm', 't']);

const minutesOk = (n: number) => Number.isInteger(n) && n >= 1 && n <= LIMIT_MIN;
const valid = (s: GoState) =>
  REGION.test(s.region) &&
  ID.test(s.station) &&
  (s.place === undefined || ID.test(s.place)) &&
  minutesOk(s.minutes) &&
  minutesOk(s.stay);

/** '#' 으로 시작하는 값. '#' 뒤는 서버로 가지 않는다. 다시 읽을 수 없는 값이면 던진다. */
export function encodeGo(s: GoState): string {
  if (!valid(s)) throw new RangeError('GoState 범위를 벗어난 값');
  const q = new URLSearchParams({ r: s.region, s: s.station });
  if (s.place !== undefined) q.set('p', s.place);
  q.set('m', String(s.minutes));
  q.set('t', String(s.stay));
  return `#${q}`;
}

export function decodeGo(hash: string): GoState | null {
  if (typeof hash !== 'string' || hash.length > MAX_LENGTH) return null;
  const q = new Map<string, string>();
  for (const [k, v] of new URLSearchParams(hash.replace(/^#/, ''))) {
    if (!KEYS.has(k) || q.has(k)) return null;
    q.set(k, v);
  }
  const m = q.get('m') ?? '';
  const t = q.get('t') ?? '';
  if (!MINUTES.test(m) || !MINUTES.test(t)) return null;

  const s: GoState = { region: q.get('r') ?? '', station: q.get('s') ?? '', minutes: Number(m), stay: Number(t) };
  const place = q.get('p');
  if (place !== undefined) s.place = place;
  return valid(s) ? s : null;
}
