/** 단골 충전소와 가 본 곳은 이 기기에만 둔다. 서버로 보내지 않는다. */
export type Fav = { region: string; station: string; name: string; seenWeek: string };
export type Car = { cap: number; now: number; target: number; typed?: number };
/** 다녀와서 남긴 한 줄. AI 는 가 본 적이 없으니 직접 본 말을 따로 둔다. */
export type Note = { place: string; name: string; station: string; text: string };
export type Saved = { favs: Fav[]; visited: string[]; notes: Note[]; chosen?: { region: string; station: string }; car?: Car };

const KEY = 'until80';
const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length < 200;
const num = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && v >= lo && v <= hi;

export function parse(raw: string | null): Saved {
  const empty: Saved = { favs: [], visited: [], notes: [] };
  if (!raw) return empty;
  let o: any;
  try {
    o = JSON.parse(raw);
  } catch {
    return empty;
  }
  if (!o || typeof o !== 'object') return empty;
  const out: Saved = {
    favs: Array.isArray(o.favs) ? o.favs.filter((f: any) => f && text(f.region) && text(f.station) && text(f.name) && text(f.seenWeek)) : [],
    visited: Array.isArray(o.visited) ? o.visited.filter(text) : [],
    notes: Array.isArray(o.notes) ? o.notes.filter((n: any) => n && text(n.place) && text(n.name) && text(n.station) && text(n.text)) : [],
  };
  // 직접 고른 충전소만 담는다. 예시로 열린 것을 담으면 예시가 바뀌어도 옛 화면이 남는다.
  if (o.chosen && text(o.chosen.region) && text(o.chosen.station)) out.chosen = { region: o.chosen.region, station: o.chosen.station };
  const c = o.car;
  if (c && num(c.cap, 10, 250) && num(c.now, 0, 100) && num(c.target, 1, 100)) {
    out.car = { cap: c.cap, now: c.now, target: c.target, ...(num(c.typed, 1, 60) ? { typed: c.typed } : {}) };
  }
  return out;
}
export function load(): Saved {
  try {
    return parse(localStorage.getItem(KEY));
  } catch {
    return parse(null);
  }
}
export function save(s: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // 저장이 막힌 브라우저에서도 이번 화면은 그대로 쓴다.
  }
}
export function toggleFav(s: Saved, f: Fav): Saved {
  const has = s.favs.some((x) => x.station === f.station);
  return { ...s, favs: has ? s.favs.filter((x) => x.station !== f.station) : [f, ...s.favs].slice(0, 20) };
}

export function addNote(s: Saved, n: Note): Saved {
  const text = n.text.trim().slice(0, 60);
  const notes = s.notes.filter((x) => x.place !== n.place);
  return {
    ...s,
    visited: s.visited.includes(n.place) ? s.visited : [...s.visited, n.place],
    notes: text ? [{ ...n, text }, ...notes].slice(0, 200) : s.notes,
  };
}
