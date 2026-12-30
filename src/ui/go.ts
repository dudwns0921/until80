import 'maplibre-gl/dist/maplibre-gl.css';
import { returnRadius, trip, walkMinutes } from '../lib/engine';
import { decodeGo, type GoState } from '../lib/handoff';
import { itinerary, type Marks, type Step } from '../lib/itinerary';
import { adjust, left, start, type Session } from '../lib/session';
import { addNote, load, save } from '../lib/store';
import type { Place, Region, Station } from '../lib/types';
import { steady } from '../lib/nearby';
import { esc, genrank, kakaoWalk, openCheck, weekText } from '../lib/words';
import { tallyHtml } from './panel';
import { RangeMap } from './map';
import { getJson, Notice } from './notice';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const root = document.querySelector<HTMLElement>('.gopage')!;
const base = root.dataset.base!;
const sheet = $('sheet');
const panel = $('panel');
const MIN = 60_000;
const KEY = 'until80-go';
/** 신호가 끊겨도 이어지도록 고른 곳까지 통째로 이 기기에 둔다. */
type Trip = { hash: string; go: GoState; place: Place; station: Station; m: number; week: string; openedAt: number; session?: Session; longer?: boolean; ended?: boolean; told?: string[]; marks?: Marks };

let t: Trip | undefined;
let view = '';
const virtual = new URLSearchParams(location.search).get('from') === 'car';
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* 저장이 막히면 이 화면에서만 쓴다 */ } };
const kst = (at: number) => new Date(at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Seoul' });

async function read(): Promise<Trip | undefined> {
  let old: Trip | undefined;
  try { old = JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? undefined; } catch { /* 깨진 저장은 버린다 */ }
  if (old && !(old.place?.best && old.station?.id && old.go?.stay)) old = undefined;
  const go = decodeGo(location.hash);
  if (!go) return old && !old.ended ? old : undefined;
  // 새로 고쳐도 시작한 시각을 잃지 않는다. 끝난 지난 충전이면 새로 시작한다.
  if (old?.hash === location.hash && !old.ended && Date.now() - old.openedAt < 3 * 60 * MIN) return old;
  const r = await getJson<Region>(`${base}data/${go.region}.json`);
  const station = r.stations.find((s) => s.id === go.station);
  const near = station?.near.find((n) => n.place === go.place) ?? (go.place ? undefined : station?.near[0]);
  const place = r.places.find((p) => p.id === near?.place);
  if (!station || !near || !place) return undefined;
  // 충전 중에 다른 곳을 다시 골랐으면, 꽂은 시각과 끝나는 시각은 그대로 이어 간다.
  const going = old && !old.ended && old.session && old.station.id === station.id && Date.now() < old.session.endsAt ? old.session : undefined;
  // 새로 고른 곳으로는 지금 출발한다
  return { hash: location.hash, go, place, station, m: near.m, week: r.week, openedAt: Date.now(), session: going, marks: going ? { leave: Date.now() } : undefined };
}

/** 같은 충전소와 남은 시간으로 처음 화면을 연다. 고르면 이 충전을 이어서 센다. */
const again = (x: Trip) => `${base}?${new URLSearchParams({ r: x.go.region, s: x.station.id, left: String(Math.max(1, left(x.session!, Date.now()))) })}`;
const out = (x: Trip) => `<div class="two"><a class="sub" href="${esc(again(x))}">다른 곳 고르기</a><button class="sub" data-stop>그만하기</button></div>`;
const steps = (x: Trip): Step[] => itinerary(x.session!, x.place, x.m, x.longer ? 60 : x.go.stay, x.marks);

function why(x: Trip) {
  const b = x.place.best;
  return `<div class="why"><div class="tally">${tallyHtml(x.place)}</div>${b.quote ? `<p class="q">“${esc(b.quote)}”</p><p class="w">${esc(b.ai)}의 말</p>` : ''}<p class="src"><a href="${esc(genrank(x.place.entityUrl))}" target="_blank" rel="noopener">GenRank 기록</a><a href="${esc(genrank(x.place.questionUrl))}" target="_blank" rel="noopener">AI 답변 원문</a><a href="${esc(openCheck(x.place.name, x.place.addr))}" target="_blank" rel="noopener">영업 중인지 확인</a></p><p class="cite">${esc(x.place.addr)}<br>출처: GenRank.com · ${weekText(x.week)}</p></div>`;
}

/** 틀은 단계가 바뀔 때만 새로 그리고, 숫자는 tick 이 고친다. */
function frame(name: string, html: string, warn = false) {
  if (view === name) return false;
  view = name;
  sheet.innerHTML = (virtual ? '<p class="tag">차량 앱의 가상 알림으로 열었어요</p>' : '') + html;
  sheet.classList.toggle('warn', warn);
  panel.style.animation = 'none';
  void panel.offsetWidth;
  panel.style.animation = '';
  // 단계가 바뀌면 접어 둔 판을 다시 펴서 새 안내를 보인다
  fold(false);
  return true;
}

function digits(el: HTMLElement, n: number, unit: string) {
  const s = String(n);
  const old = el.dataset.v ?? '';
  if (old === s + unit) return;
  el.dataset.v = s + unit;
  el.setAttribute('aria-label', `${s}${unit}`);
  const before = old.replace(/\D/g, '').padStart(s.length, ' ');
  el.innerHTML = [...s].map((d, i) => `<span class="dg${old && before.at(i - s.length) !== d ? ' go' : ''}"><b>${d}</b></span>`).join('') + `<small>${unit}</small>`;
}

// ---- 내 자리. 이 기기에서만 쓰고 보내지 않는다.
let map: RangeMap | undefined;
let me: { lat: number; lng: number } | undefined;
let watch = 0;
const far = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => Math.hypot((a.lat - b.lat) * 111000, (a.lng - b.lng) * 111320 * Math.cos((a.lat * Math.PI) / 180));
function follow() {
  const say = (s: string) => { const m = document.getElementById('msg'); if (m) m.textContent = s; };
  if (!navigator.geolocation) return say('이 기기에서는 위치를 쓸 수 없어요. 시각대로 움직이면 돼요');
  if (watch) return;
  say('내 위치를 찾는 중이에요');
  watch = navigator.geolocation.watchPosition(({ coords }) => {
    const p = { lat: coords.latitude, lng: coords.longitude };
    if (!t) return;
    // 차에서 3km 넘게 떨어졌으면 지금 충전하는 사람이 아니다.
    if (far(p, t.station) > 3000) { me = undefined; return say('충전소에서 멀리 있어요. 시각으로만 알려 드려요'); }
    const first = !me;
    me = steady(me, p, coords.accuracy);
    if (first) say('');
    tick();
  }, () => { navigator.geolocation.clearWatch(watch); watch = 0; me = undefined; say('위치를 쓸 수 없어요. 시각대로 움직이면 돼요'); }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20_000 });
  void (navigator as any).wakeLock?.request('screen').catch(() => {});
}

function tick() {
  if (!t) return;
  const now = Date.now();
  if (!t.session) {
    const late = now - t.openedAt >= 5 * MIN;
    const est = trip(t.m, t.go.stay, t.go.minutes);
    frame(late ? 'late' : 'ask', late
      ? `<h1>언제 꽂으셨어요?</h1><p class="d">차 화면을 넘긴 지 5분이 지났어요</p>${why(t)}<button class="btn" data-ago="0">방금</button><div class="two"><button class="sub" data-ago="5">5분 전</button><button class="sub" data-ago="10">10분 전</button></div><button class="sub one" data-fix>충전기에 뜬 시간으로 맞추기</button>`
      : `<h1>충전을 시작하셨나요?</h1><p class="d">${esc(t.place.name)}, 걸어서 약 ${walkMinutes(t.m)}분. ${est.fits ? `다녀오면 ${est.spare}분 남아요` : '시간이 빠듯해요'}</p>${why(t)}<button class="btn" data-ago="0">네, 시작했어요</button><button class="sub one" data-fix>충전기에 뜬 시간이 달라요</button>`);
    return;
  }
  const list = steps(t);
  const at = (k: Step['kind']) => list.find((s) => s.kind === k)?.at;
  const done = at('done')!;
  const plan = at('turnback');
  // 내 자리를 알면 거기서 걸어 돌아올 시간으로, 모르면 고른 곳까지의 시간으로 센다.
  const walk = walkMinutes(me ? far(me, t.station) : t.m) * MIN;
  const marks = t.marks ?? {};
  const turn = plan === undefined ? undefined : marks.turnback ?? (me ? done - walk - 2 * MIN : plan);
  const radius = returnRadius((done - now) / MIN);
  map?.live(t.station, radius, me, turn === undefined || now >= turn);
  const latest = done - walk - 2 * MIN;
  if (now >= done) {
    tell('done', '충전이 끝났어요. 출발하세요');
    const n = load().notes.find((x) => x.place === t!.place.id);
    frame('done', `<h1>충전이 끝났어요<br>출발하세요</h1><p class="d">급속충전구역에는 ${kst(at('limit')!)}까지만 머물 수 있어요</p><form class="why" id="note"><label class="field" style="margin-top:0">AI는 ${esc(t.place.name)}에 가 본 적이 없어요. 가 보니 어땠어요?<input name="text" maxlength="60" value="${esc(n?.text ?? '')}" placeholder="직접 본 한 줄" autocomplete="off"></label><p class="hint">이 기기에만 남고, 이 충전소에 다시 오면 보여 드려요</p><button class="btn">다녀왔어요</button></form><div class="two"><button class="sub" data-skip>안 갔어요</button><button class="sub" data-fix>아직 충전 중이에요</button></div>`, true);
    return;
  }
  if (marks.car !== undefined) {
    if (frame('car', `<p class="k">충전 끝까지</p><p class="n" id="num" role="text"></p><p class="d" id="rd"></p><div class="bar"><i class="b"></i></div><button class="sub one" data-fix>충전기에 뜬 시간으로 맞추기</button>${out(t)}<p class="msg">출처: GenRank.com · ${weekText(t.week)}</p>`)) bar(0);
    const ms = done - now;
    if (ms > MIN) digits($('num'), Math.ceil(ms / MIN), '분'); else digits($('num'), Math.ceil(ms / 1000), '초');
    $('rd').textContent = `차에 도착했어요. 충전은 ${kst(done)}에 끝나요`;
    bar((now - t.session.startedAt) / (done - t.session.startedAt));
    return;
  }
  if (turn === undefined || now >= turn) {
    const lateBy = Math.ceil((now + walk - done) / MIN);
    const back = marks.turnback !== undefined;
    const canStay = !me && !back && turn !== undefined && !t.longer && now < latest - MIN;
    if (turn !== undefined && !back) tell('turnback', '지금 돌아서세요');
    if (frame(`turn${canStay ? 1 : 0}${back ? 'b' : ''}`, `<h1 id="tt"></h1><p class="d" id="td"></p><div class="bar"><i class="b"></i></div><a class="btn" style="margin-top:16px" href="${esc(kakaoWalk(t.place, t.station))}" target="_blank" rel="noopener">차까지 길 찾기</a>${turn !== undefined ? `<button class="sub one" data-mark="car">차에 도착했어요</button>` : ''}${canStay ? `<button class="sub one" data-longer>아직 안 나왔어요</button>` : ''}<button class="sub one" data-fix>충전기에 뜬 시간으로 맞추기</button>${turn === undefined ? out(t) : `<button class="sub one" data-stop>그만하기</button>`}<p class="msg">출처: GenRank.com · ${weekText(t.week)}</p>`, true)) bar(0);
    $('tt').textContent = turn === undefined ? '이번엔 차에서 쉬세요' : back ? '차로 돌아가는 중이에요' : '지금 돌아서세요';
    $('td').textContent = turn === undefined ? '남은 시간 안에 다녀오기 어려워요' : lateBy > 0 ? `지금 나와도 충전이 ${lateBy}분 먼저 끝나요` : `걸어서 약 ${walk / MIN}분, 충전은 ${kst(done)}에 끝나요`;
    bar((now - t.session.startedAt) / (done - t.session.startedAt));
    return;
  }
  const next = marks.arrive === undefined ? 'arrive' : 'turnback';
  frame(`run-${next}`, `<p class="k">돌아설 때까지</p><p class="n" id="num" role="text"></p><p class="d" id="rd"></p><div class="bar"><i class="a"></i><i class="b"></i></div><ol class="steps" id="steps"></ol>${why(t)}<a class="btn" href="${esc(kakaoWalk(t.station, t.place))}" target="_blank" rel="noopener">카카오맵으로 길 찾기</a><button class="sub one" data-mark="${next}">${next === 'arrive' ? `${esc(t.place.name)}에 도착했어요` : '지금 돌아설게요'}</button><div class="two"><button class="sub" data-me>내 위치 켜기</button><button class="sub" data-fix>충전 시간 고치기</button></div>${out(t)}<p class="msg" id="msg" role="status">지도의 원은 지금 걸어서 돌아올 수 있는 거리예요. 화면을 켜 두면 돌아설 때 소리로 알려 드려요</p>`);
  const ms = turn - now;
  if (ms > MIN) digits($('num'), Math.ceil(ms / MIN), '분'); else digits($('num'), Math.ceil(ms / 1000), '초');
  $('rd').textContent = me ? `지금 자리에서 ${kst(turn)}에 돌아서면 돼요` : `${kst(turn)}에 나오면 돼요. 충전은 ${left(t.session, now)}분 남았어요`;
  const span = done - t.session.startedAt;
  sheet.querySelector<HTMLElement>('.bar .a')!.style.transform = `scaleX(${(turn - t.session.startedAt) / span})`;
  bar((now - t.session.startedAt) / span);
  const cur = list.filter((s) => s.at <= now).at(-1);
  const html = list.map((s) => `<li class="${s === cur ? 'now' : s.at < now ? 'past' : ''}"><time>${kst(s.at)}</time><span>${esc(s.text)}</span></li>`).join('');
  if ($('steps').innerHTML !== html) $('steps').innerHTML = html;
}
const bar = (k: number) => { sheet.querySelector<HTMLElement>('.bar .b')!.style.transform = `scaleX(${Math.min(1, Math.max(0, k))})`; };

// ---- 판 접고 펴기. 손잡이를 끌어내리면 접히고 끌어올리면 펴진다. 누르면 바뀐다.
function fold(low: boolean) {
  panel.classList.toggle('low', low);
  const g = $('grab');
  g.setAttribute('aria-expanded', String(!low));
  g.setAttribute('aria-label', low ? '일정 판 펴기' : '일정 판 접기');
}
{
  const g = $('grab');
  let y0: number | undefined;
  g.addEventListener('pointerdown', (e) => { y0 = e.clientY; g.setPointerCapture(e.pointerId); });
  g.addEventListener('pointerup', (e) => {
    if (y0 === undefined) return;
    const dy = e.clientY - y0;
    y0 = undefined;
    fold(Math.abs(dy) < 12 ? !panel.classList.contains('low') : dy > 0);
  });
  g.addEventListener('pointercancel', () => { y0 = undefined; });
  g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fold(!panel.classList.contains('low')); } });
}

// ---- 화면이 켜져 있을 때의 소리와 진동
let audio: AudioContext | undefined;
const wake = () => { try { audio ??= new AudioContext(); void audio.resume(); } catch { /* 소리를 못 쓰는 브라우저 */ } };
function tell(kind: string, text: string) {
  if (!t || t.told?.includes(kind)) return;
  t.told = [...(t.told ?? []), kind];
  store();
  document.title = text;
  navigator.vibrate?.([300, 150, 300]);
  if (audio?.state !== 'running') return;
  for (const i of [0, 1, 2]) {
    const o = audio.createOscillator();
    const g = audio.createGain();
    const at = audio.currentTime + i * 0.35;
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.25, at + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
    o.connect(g).connect(audio.destination);
    o.start(at);
    o.stop(at + 0.3);
  }
}

sheet.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button');
  if (!b || !t) return;
  wake();
  if (b.dataset.ago !== undefined) { t.session = start(Date.now() - Number(b.dataset.ago) * MIN, t.go.minutes); t.told = []; t.marks = {}; store(); tick(); }
  // 예상보다 빨리 가거나 일찍 돌아서면, 누른 시각부터 뒤 일정을 다시 짠다
  if (b.dataset.mark) { t.marks = { ...t.marks, [b.dataset.mark]: Date.now() }; store(); tick(); }
  if ('fix' in b.dataset) { $<HTMLFormElement>('fix').reset(); $<HTMLDialogElement>('d-fix').showModal(); }
  if ('longer' in b.dataset) { t.longer = true; t.told = t.told?.filter((x) => x !== 'turnback'); store(); tick(); }
  if ('me' in b.dataset) follow();
  if ('skip' in b.dataset) finish();
  if ('stop' in b.dataset && confirm('이 일정을 그만할까요? 충전 시간 알림도 멈춰요')) finish();
});
function finish() { if (t) { t.ended = true; store(); } location.href = base; }
sheet.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!t) return;
  const text = String(new FormData(e.target as HTMLFormElement).get('text') ?? '');
  save(addNote(load(), { place: t.place.id, name: t.place.name, station: t.station.id, text }));
  finish();
});
$('fix').addEventListener('submit', (e) => {
  e.preventDefault();
  const m = Number(new FormData(e.target as HTMLFormElement).get('m'));
  if (!t || !(m >= 1 && m <= 60)) return;
  t.session = t.session ? adjust(t.session, Date.now(), m) : start(Date.now(), m);
  t.told = [];
  store();
  view = '';
  $<HTMLDialogElement>('d-fix').close();
  tick();
});
$('d-fix').addEventListener('click', (e) => { if (e.target === $('d-fix') || (e.target as HTMLElement).closest('[data-close]')) $<HTMLDialogElement>('d-fix').close(); });

const notice = new Notice($('oops'));
async function boot() {
  t = await read();
  if (!t) {
    sheet.innerHTML = `<h1>${location.hash ? '이 주소로는 열 수 없어요' : '아직 고른 곳이 없어요'}</h1><p class="d">차 화면의 QR 코드를 다시 찍거나, 휴대폰에서 바로 골라 보세요</p><a class="btn" style="margin-top:20px" href="${base}">휴대폰에서 고르기</a><p class="msg">출처: GenRank.com</p>`;
    return;
  }
  store();
  tick();
  setInterval(tick, 1000);
  const x = t;
  void notice.watch(async () => {
    const m = await RangeMap.create($('map'), x.station, { interactive: true, attr: 'top-right' });
    m.show(x.station, 0, [{ id: x.place.id, lat: x.place.lat, lng: x.place.lng, state: 'sel', above: x.place.lat > x.station.lat, html: `${esc(x.place.name)}<small>걸어서 약 ${walkMinutes(x.m)}분</small>`, label: x.place.name }], { top: 60, right: 80, bottom: 100, left: 80 });
    map = m;
    tick();
  }, { slow: '지도가 오래 걸려요', fail: '지도를 못 받았어요. 일정은 그대로 쓸 수 있어요' });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
window.addEventListener('hashchange', () => location.reload());
void notice.watch(boot, { slow: '자료가 오래 걸려요', fail: '자료를 못 받았어요. 연결을 확인해 주세요' });
