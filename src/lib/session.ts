import { LIMIT_MIN } from './engine';

/** epoch ms 두 개뿐이라 그대로 저장했다가 읽어도 남은 시간이 맞는다. */
export type Session = { startedAt: number; endsAt: number };

const MIN = 60_000;

function endAt(startedAt: number, now: number, minutes: number): number {
  if (!Number.isFinite(now)) throw new RangeError(`now: ${now}`);
  if (!Number.isFinite(minutes) || minutes < 0) throw new RangeError(`minutes: ${minutes}`);
  // 급속충전구역 60분에서 자른다.
  return Math.min(now + Math.round(minutes * MIN), startedAt + LIMIT_MIN * MIN);
}

export function start(now: number, minutes: number): Session {
  return { startedAt: now, endsAt: endAt(now, now, minutes) };
}

/** 남은 분. 부풀리지 않게 내림한다. 초까지 보이려면 endsAt 을 쓴다. */
export function left(s: Session, now: number): number {
  // 시계가 시작 전으로 돌아가면 시작 시각으로 본다.
  return Math.max(0, Math.floor((s.endsAt - Math.max(now, s.startedAt)) / MIN));
}

/** 충전기에 뜬 남은 시간으로 고친다. 1시간 제한은 처음 시작 시각부터 그대로 센다. */
export function adjust(s: Session, now: number, minutes: number): Session {
  // 시계가 돌아갔으면 예전 시작 시각은 쓸 수 없으므로 새 시계에 맞춘다.
  const startedAt = Math.min(s.startedAt, now);
  return { startedAt, endsAt: endAt(startedAt, now, minutes) };
}
