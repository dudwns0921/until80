import { BUFFER_MIN, LIMIT_MIN, walkMinutes } from './engine';
import type { Session } from './session';
import type { Place } from './types';

/** at 은 epoch ms */
export type Step = { at: number; kind: 'leave' | 'arrive' | 'turnback' | 'car' | 'done' | 'limit'; text: string };

const MIN = 60_000;

/** 자료에 있는 메뉴만 말한다. 가격, 대기, 영업시간은 자료에 없으므로 말하지 않는다. */
function menuText(place: Place): string {
  const menu = place.menu.map((m) => m.name.trim()).filter(Boolean).slice(0, 2);
  if (menu.length === 0) return '';
  return ` · ${menu.join(', ')} · AI 답변에 나온 메뉴`;
}

/** 사람이 직접 마친 단계의 시각. 예상보다 빨리 가거나 일찍 돌아서면 그 시각부터 다시 센다. */
export type Marks = Partial<Record<'leave' | 'arrive' | 'turnback' | 'car', number>>;

/**
 * 돌아서기는 머물기를 마친 때와 최종 한계(끝 - 걷기 - 여유) 가운데 이른 쪽이다.
 * 도착하자마자 돌아서야 하면 다녀오는 단계 없이 done 과 limit 만 돌려준다.
 * marks 가 있으면 그 단계는 적힌 시각으로 두고, 뒤 단계를 거기서부터 다시 짠다.
 */
export function itinerary(s: Session, place: Place, m: number, stay: number, marks: Marks = {}): Step[] {
  const walk = walkMinutes(m);
  const limit = s.startedAt + LIMIT_MIN * MIN;
  const done = Math.min(s.endsAt, limit);
  const leave = marks.leave ?? s.startedAt;
  const arrive = marks.arrive ?? leave + walk * MIN;
  const latest = done - (walk + BUFFER_MIN) * MIN;
  const turnback = marks.turnback ?? Math.min(arrive + stay * MIN, latest);
  const car = marks.car ?? turnback + walk * MIN;
  const went = marks.arrive !== undefined || marks.turnback !== undefined || marks.car !== undefined;

  const steps: Step[] = [];
  if (turnback > arrive || went) {
    const stayMin = Math.max(0, Math.floor((turnback - arrive) / MIN));
    const slack = Math.floor((latest - turnback) / MIN);
    steps.push(
      { at: leave, kind: 'leave', text: `${place.name}까지 걸어서 약 ${walk}분` },
      { at: arrive, kind: 'arrive', text: `${place.name} 도착${marks.turnback !== undefined ? '' : ` · ${stayMin}분 머물기`}${menuText(place)}` },
      { at: turnback, kind: 'turnback', text: marks.turnback !== undefined ? '차로 돌아섰어요' : slack > 0 ? `차로 돌아서기 · ${slack}분까지는 더 있어도 돼요` : '차로 돌아서기 · 더 늦으면 안 돼요' },
      { at: car, kind: 'car', text: marks.car !== undefined ? '차에 도착했어요' : '차에 도착' },
    );
  }
  steps.push(
    { at: done, kind: 'done', text: '충전 끝' },
    { at: limit, kind: 'limit', text: '급속충전구역 1시간 제한' },
  );
  return steps;
}
