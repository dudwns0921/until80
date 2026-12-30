import 'maplibre-gl/dist/maplibre-gl.css';
import qrcode from 'qrcode-generator';
import { chargeMinutes } from '../lib/engine';
import { encodeGo } from '../lib/handoff';
import { readLive, type Live } from '../lib/live';
import { choices, EXAMPLE, freshNear, reach, topCat, type Cat, type Choice } from '../lib/pick';
import { nearest, steady, weekly, type Hit, type Row } from '../lib/nearby';
import { load, save, toggleFav, type Car } from '../lib/store';
import type { Region, Station } from '../lib/types';
import { esc, genrank, kakaoWalk } from '../lib/words';
import { RangeMap, type Pin } from './map';
import { getJson, Notice } from './notice';
import { eachHtml, nearHtml, pickHtml, sayHtml, weeklyHtml } from './panel';
import { Sheet } from './sheet';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const root = document.querySelector<HTMLElement>('.home')!;
const base = root.dataset.base!;
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;

let saved = load();
let region: Region;
let station: Station;
let cat: Cat = 'cafe';
let minutes = EXAMPLE.minutes;
let picked = '';
let map: RangeMap | undefined;
let list: Choice[] = [];
const seen = new Map<string, string>(); // 단골 충전소를 마지막으로 본 주
for (const f of saved.favs) seen.set(f.station, f.seenWeek);

let live: Live | undefined; // 차량 앱이 알려 준 값. 있으면 직접 넣은 값보다 먼저다
const car = (): Car => live ?? saved.car ?? { cap: EXAMPLE.cap, now: EXAMPLE.now, target: EXAMPLE.target };
let typed: number | undefined; // 직접 맞춘 충전 시간. 이번 충전에만 쓰므로 저장하지 않는다
let going: { station: string; left: number } | undefined; // 휴대폰 일정에서 다른 곳을 고르러 왔을 때 남은 충전 시간
/** 차량 앱 안에서 열렸나. 앱이 user agent 끝에 이름을 붙인다. */
const inCar = /\buntil80-aaos\b/.test(navigator.userAgent);
document.documentElement.classList.toggle('in-car', inCar);
const phone = () => matchMedia('(max-width: 900px)').matches;
// 휴대폰에서만 움직이는 아래 판. 접으면 고른 곳의 이름과 시간만 남는다
const sheet = new Sheet(root, $('side'), $('roll'), $('grab'), { peek: () => (root.dataset.mode === 'near' ? 100 : $('pick').offsetHeight + 104), top: () => 76, on: phone });

async function getRegion(slug: string): Promise<Region> {
  if (!SLUG.test(slug)) throw new Error('region');
  return getJson<Region>(`${base}data/${slug}.json`);
}

/** 글이 바뀔 때만 움직인다. 시간만 조금 바뀌면 숫자만 갈아 끼운다. */
function swap(el: HTMLElement, html: string, move: boolean) {
  if (el.innerHTML === html) return;
  el.innerHTML = html;
  if (!move) return el.querySelectorAll<HTMLElement>('s').forEach((s) => (s.style.animation = 'none'));
  el.classList.remove('swap');
  void el.offsetWidth;
  el.classList.add('swap');
}

let shown = '';
function draw() {
  list = choices(region, station, cat, minutes, saved.visited);
  const best = live?.done ? undefined : (list.find((c) => c.fits && c.place.id === picked) ?? list[0]);
  const fits = best?.fits ? best : undefined;
  const key = `${station.id}/${cat}/${fits?.place.id ?? (live?.done ? 'done' : 'none')}`;
  swap($('pick'), live?.done ? '<h1>충전이<br>끝났어요</h1><p class="t">이제 출발하세요</p>' : pickHtml(best, cat, minutes), key !== shown);
  swap($('say'), live?.done ? '' : sayHtml(best, cat, region.week), key !== shown);
  shown = key;

  const ok = live?.done ? [] : list.filter((c) => c.fits);
  const gone = station.near.length - station.near.filter((n) => !saved.visited.includes(n.place)).length;
  $('undo').hidden = !gone;
  $('undo').textContent = `가 본 곳 ${gone}곳을 빼고 골랐어요. 다시 넣기`;
  $('next').hidden = ok.length < 2;
  $('been').hidden = !fits;
  $('been').style.gridColumn = ok.length < 2 ? '1/-1' : '';
  const go = $<HTMLButtonElement>('go');
  const need = best && !fits ? best.walk * 2 + best.stay + 2 : 0;
  const walk = $<HTMLAnchorElement>('walk');
  walk.hidden = !fits || inCar;
  $('own').hidden = !!live;
  if (fits) walk.href = kakaoWalk(station, fits.place);
  go.hidden = !fits && !(need && need <= 60);
  go.textContent = fits ? (phone() && !inCar ? '이 일정으로 출발하기' : '휴대폰으로 가져가기') : `${need}분으로 맞춰 보기`;

  // 내리면 차 화면이 꺼지므로, 충전소를 고르자마자 휴대폰으로 넘길 수 있게 한다
  $('hand').hidden = !fits;
  if (fits) $('hand-code').innerHTML = qrSvg(goUrl(fits));

  const c = car();
  $('stn').textContent = station.name;
  $('carline').textContent = going && !live && !typed ? `충전 중, 남은 시간 · 급속 ${station.kw}kW` : live ? `${live.done ? '충전 끝' : live.left ? '충전 중, 차가 알려 준 시간' : `내 차 ${c.now}%에서 ${c.target}%까지`} · 급속 ${station.kw}kW` : typed ? `직접 맞춘 시간 · 급속 ${station.kw}kW` : `${saved.car ? '넣은 배터리' : '예시 차량'} ${c.now}%에서 ${c.target}%까지 · 급속 ${station.kw}kW`;
  $('bat').style.setProperty('--n', String(c.now / 100));
  $('bat').style.setProperty('--t', String(Math.max(c.now, c.target) / 100));
  const fav = saved.favs.some((f) => f.station === station.id);
  $('star').setAttribute('aria-pressed', String(fav));
  $('star').setAttribute('aria-label', fav ? '단골 충전소에서 빼기' : '단골 충전소로 저장');
  $('min').innerHTML = `${minutes}<small>분</small>`;
  const dial = $<HTMLInputElement>('dial');
  dial.value = String(minutes);
  dial.style.setProperty('--v', `${((minutes - 5) / 55) * 100}%`);
  document.querySelectorAll<HTMLElement>('[data-cat]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === cat)));

  if (!map) return;
  // 이름표가 겹치지 않게 고른 곳과 앞의 몇 곳만 보인다.
  const some = [...new Set([...(fits ? [fits] : []), ...list])].slice(0, phone() ? 4 : 7);
  const pins: Pin[] = some.map((x) => ({
    id: x.place.id, lat: x.place.lat, lng: x.place.lng, above: x.place.lat > station.lat,
    state: x === fits ? 'sel' : x.fits ? 'ok' : 'no',
    html: `${esc(x.place.name.length > 14 ? `${x.place.name.slice(0, 13)}…` : x.place.name)}<small>${x.fits ? `${x.walk}분` : `${x.short}분 모자라요`}</small>`,
    label: `${x.place.name}, ${x.fits ? `걸어서 약 ${x.walk}분` : `${x.short}분 모자라요`}`,
  }));
  map.show(station, reach(cat, minutes), pins, phone() ? { top: 180, right: 130, bottom: sheet.size('half') + 74, left: 90 } : { top: 110, right: 290, bottom: 200, left: 200 });
}

function news() {
  const el = $('news');
  const last = seen.get(station.id);
  const fav = saved.favs.some((f) => f.station === station.id);
  const n = freshNear(region, station).length;
  const note = saved.notes.find((x) => x.station === station.id);
  el.hidden = !note && !(fav && n);
  if (!(fav && n)) return void (note && (el.textContent = `지난번 ${note.name}: “${note.text}”`));
  el.textContent = last && last < region.week ? `단골 충전소에 지난주 답에는 없던 추천이 ${n}곳 있어요` : `지난주 답에는 없던 추천이 ${n}곳 있어요`;
}

function timeFromCar() {
  if (live?.left) return void (minutes = live.left);
  if (live?.done) return void (minutes = 5);
  if (typed) return void (minutes = typed);
  if (going?.station === station.id) return void (minutes = going.left);
  const c = car();
  const r = chargeMinutes({ capacityKwh: c.cap, nowPct: c.now, targetPct: c.target, chargerKw: station.kw });
  if (!('error' in r)) minutes = Math.max(5, r.minutes);
  else if (live) minutes = 5; // 차가 이미 다 찼다
}

async function open(slug: string, id: string, chosen = true) {
  const r = region?.slug === slug ? region : await getRegion(slug);
  const s = r.stations.find((x) => x.id === id);
  if (!s) throw new Error('station');
  if (station?.id !== s.id) typed = undefined;
  if (going && going.station !== s.id) going = undefined;
  region = r;
  station = s;
  if (root.dataset.mode !== 'rec') { root.dataset.mode = 'rec'; sheet.to('half'); }
  map?.spot();
  picked = '';
  timeFromCar();
  cat = topCat(r, s, minutes, saved.visited);
  draw();
  news();
  saved = { ...saved, ...(chosen ? { chosen: { region: slug, station: id } } : {}), favs: saved.favs.map((f) => (f.station === id ? { ...f, seenWeek: r.week } : f)) };
  save(saved);
}

/** 차량 앱이 배터리나 충전 상태가 바뀔 때마다 부른다. 고른 가게는 그대로 둔다. */
Object.assign(window, {
  until80Car(v: unknown) {
    live = readLive(v);
    if (!station || root.dataset.mode !== 'rec') return;
    timeFromCar();
    draw();
  },
});

const setMinutes = (n: number) => { typed = minutes = Math.min(60, Math.max(5, Math.round(n) || 5)); draw(); };
$('dial').addEventListener('input', (e) => setMinutes(Number((e.target as HTMLInputElement).value)));
document.querySelectorAll<HTMLElement>('[data-d]').forEach((b) => b.addEventListener('click', () => setMinutes(minutes + Number(b.dataset.d))));
document.querySelectorAll<HTMLElement>('[data-cat]').forEach((b) => b.addEventListener('click', () => { cat = b.dataset.cat as Cat; picked = ''; draw(); }));
$('say').addEventListener('click', (e) => {
  const c = current();
  if (!c || !(e.target as HTMLElement).closest('[data-tally]')) return;
  $('ai-h').textContent = c.place.brand ?? c.place.name;
  $('ai-list').innerHTML = eachHtml(c.place);
  $<HTMLAnchorElement>('ai-q').href = genrank(c.place.questionUrl);
  $<HTMLDialogElement>('d-ai').showModal();
});
$('next').addEventListener('click', () => {
  const ok = list.filter((c) => c.fits);
  const i = ok.findIndex((c) => c.place.id === picked);
  picked = ok[(Math.max(0, i) + 1) % ok.length].place.id;
  draw();
});
const current = () => list.find((c) => c.fits && c.place.id === picked) ?? (list[0]?.fits ? list[0] : undefined);
$('been').addEventListener('click', () => {
  const c = current();
  if (!c) return;
  saved = { ...saved, visited: [...saved.visited, c.place.id] };
  save(saved);
  picked = '';
  draw();
});
$('undo').addEventListener('click', () => {
  const here = new Set(station.near.map((n) => n.place));
  saved = { ...saved, visited: saved.visited.filter((v) => !here.has(v)) };
  save(saved);
  draw();
});
$('star').addEventListener('click', () => {
  saved = toggleFav(saved, { region: region.slug, station: station.id, name: station.name, seenWeek: region.week });
  save(saved);
  draw();
  news();
});

function goUrl(c: Choice): string {
  const url = new URL(`${base}go/`, location.href);
  url.hash = encodeGo({ region: region.slug, station: station.id, place: c.place.id, minutes, stay: c.stay });
  return url.href;
}
function qrSvg(text: string): string {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}
$('hand').addEventListener('click', () => $('go').click());
$('go').addEventListener('click', () => {
  const c = current();
  if (!c) return setMinutes(list[0].walk * 2 + list[0].stay + 2);
  if (phone() && !inCar) return void (location.href = goUrl(c));
  $('code').innerHTML = qrSvg(goUrl(c));
  $('qr-p').textContent = `${c.place.name}까지 가는 길과 돌아설 시각이 넘어가요. 충전기를 꽂고 휴대폰에서 시작을 누르세요.`;
  $<HTMLDialogElement>('d-qr').showModal();
});
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog')!.close()));
document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

// ---- 충전소와 차 고르기
let index: Promise<{ names: Record<string, string>; list: Row[] }> | undefined;
const stations = () => (index ??= getJson<{ names: Record<string, string>; list: Row[] }>(`${base}stations.json`).catch((e) => { index = undefined; throw e; }));

function rows(items: { slug: string; id: string; name: string; note: string; hot?: boolean }[]) {
  $('found').innerHTML = items.map((x) => `<li><button type="button" data-r="${esc(x.slug)}" data-s="${esc(x.id)}">${esc(x.name)}<small class="${x.hot ? 'new' : ''}">${esc(x.note)}</small></button></li>`).join('');
}
const msg = (t: string) => { $('find-msg').textContent = t; };
const favRows = () => rows(saved.favs.map((f) => ({ slug: f.region, id: f.station, name: f.name, note: f.seenWeek < root.dataset.week! ? '단골 충전소 · 새 주 자료가 나왔어요' : '단골 충전소', hot: f.seenWeek < root.dataset.week! })));

$('where').addEventListener('click', () => {
  $<HTMLInputElement>('find').value = '';
  $('car-msg').textContent = '';
  msg('위치는 이 기기에서만 쓰고 보내지 않아요');
  favRows();
  $<HTMLDialogElement>('d-set').showModal();
});
let turn = 0;
$('find').addEventListener('input', async (e) => {
  const words = (e.target as HTMLInputElement).value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const me = ++turn;
  if (!words.length) return void (msg('위치는 이 기기에서만 쓰고 보내지 않아요'), favRows());
  try {
    const all = await stations();
    if (me !== turn) return;
    const hit = all.list.filter((r) => words.every((w) => `${r[2]} ${r[3]} ${all.names[r[0]]}`.toLowerCase().includes(w)));
    rows(hit.slice(0, 12).map((r) => ({ slug: r[0], id: r[1], name: r[2], note: `${r[3]} · ${r[4]}kW · 근처 ${r[7]}곳` })));
    msg(hit.length ? `${hit.length}곳 중 ${Math.min(12, hit.length)}곳` : '찾는 충전소가 없어요. AI 추천 장소가 540m 안에 있는 급속충전소만 있어요');
  } catch {
    if (me === turn) msg('충전소 목록을 받지 못했어요. 잠시 뒤 다시 해 주세요');
  }
});
// ---- 주변 충전소 고르기
let mine: { lat: number; lng: number } | undefined;
let hits: Hit[] = [];
const nearMode = () => root.dataset.mode === 'near';

function drawNear(at: { lat: number; lng: number }) {
  if (!map) return;
  const pins: Pin[] = hits.map(({ row }) => ({ id: row[1], lat: row[5], lng: row[6], above: row[5] > at.lat, state: 'ok', html: `${esc(row[2].length > 12 ? `${row[2].slice(0, 11)}…` : row[2])}<small>${row[4]}kW</small>`, label: `${row[2]}, ${row[4]}kW` }));
  map.show(at, 0, pins, phone() ? { top: 130, right: 104, bottom: sheet.size('half') + 120, left: 104 } : { top: 160, right: 130, bottom: 90, left: 130 }, false);
  map.spot(mine === at ? mine : undefined);
}
let center: { lat: number; lng: number };
async function showNear(at: { lat: number; lng: number }) {
  const all = await stations();
  center = at;
  hits = nearest(all.list, at, 5);
  root.dataset.mode = 'near';
  const own = mine === at;
  $('chargers').innerHTML = nearHtml(hits, saved.favs.map((f) => f.station), own);
  $('near-note').textContent = own
    ? hits[0].m > 1500 ? '가까운 곳에 AI 추천이 있는 급속충전소가 없어서, 조금 먼 곳까지 찾았어요' : '지금 위치에서 가까운 급속충전소 순서예요'
    : '충전이 끝나기 전에 다녀올 AI 추천 장소를 골라요';
  // 단골 충전소의 소식은 목록보다 먼저, 아니면 목록 뒤에 둔다
  const w = weekly(all.list, at, saved.favs.map((f) => f.station));
  const box = $('weekly');
  box.innerHTML = weeklyHtml(w);
  box.classList.toggle('fav', !!w?.fav);
  if (w?.fav) $('chargers').before(box); else $('chargers').after(box);
  drawNear(at);
}
async function choose(slug: string, id: string) {
  await open(slug, id);
  history.pushState(null, '', `?${new URLSearchParams({ r: slug, s: id })}`);
  sheet.to('half');
}
const tell = (s: string) => { notice.say(s); setTimeout(() => notice.hide(), 5000); };
const pickStation = (slug: string, id: string) => choose(slug, id).catch(() => tell('이 충전소를 열지 못했어요. 다른 충전소를 골라 주세요'));
$('chargers').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-s]');
  if (b) void pickStation(b.dataset.r!, b.dataset.s!);
});
$('weekly').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-s]');
  if (!b) return;
  void pickStation(b.dataset.r!, b.dataset.s!).then(() => {
    const p = region?.places.find((x) => x.id === b.dataset.p);
    if (!p || station.id !== b.dataset.s) return;
    cat = p.cat;
    picked = p.id;
    draw();
  });
});
const noGeo = (e: GeolocationPositionError) =>
  e.code === e.PERMISSION_DENIED
    ? `${inCar ? '차 설정에서 이 앱의' : '브라우저 설정에서'} 위치 권한을 허용하거나, 이름으로 찾아 주세요`
    : `위치를 찾지 못했어요. ${inCar ? '차' : '기기'} 설정에서 위치가 켜져 있는지 보거나, 이름으로 찾아 주세요`;
/** 위치는 이 기기 밖으로 나가지 않는다. */
/** auto 는 첫 화면에서 스스로 찾을 때. 그사이 충전소를 골랐으면 화면을 바꾸지 않는다. */
function locate(auto = false) {
  const b = $('near');
  if (!navigator.geolocation) return tell('이 기기에서는 위치를 쓸 수 없어요. 이름으로 찾아 주세요');
  if (b.getAttribute('aria-busy') === 'true') return;
  b.setAttribute('aria-busy', 'true');
  notice.say('위치를 찾는 중이에요');
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    mine = steady(mine, { lat: coords.latitude, lng: coords.longitude }, coords.accuracy * 2, 100);
    if (auto && !nearMode()) { b.setAttribute('aria-busy', 'false'); return notice.hide(); }
    if (location.search) history.pushState(null, '', location.pathname);
    showNear(mine).then(() => notice.hide()).catch(() => tell('충전소 목록을 받지 못했어요. 잠시 뒤 다시 해 주세요')).finally(() => b.setAttribute('aria-busy', 'false'));
  }, (e) => { b.setAttribute('aria-busy', 'false'); if (auto && !nearMode()) return notice.hide(); tell(noGeo(e)); }, { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 });
}
$('near').addEventListener('click', () => locate());
$('search').addEventListener('click', () => { $('where').click(); $('find').focus(); });
$('other').addEventListener('click', () => {
  history.pushState(null, '', location.pathname);
  showNear(mine ?? { lat: station.lat, lng: station.lng }).catch(() => tell('충전소 목록을 받지 못했어요. 잠시 뒤 다시 해 주세요'));
});
$('here').addEventListener('click', () => {
  if (!navigator.geolocation) return msg('이 기기에서는 위치를 쓸 수 없어요. 이름으로 찾아 주세요');
  msg('위치를 찾는 중이에요');
  const me = ++turn;
  navigator.geolocation.getCurrentPosition(async ({ coords }) => {
    try {
      const all = await stations();
      if (me !== turn) return;
      const k = Math.cos((coords.latitude * Math.PI) / 180);
      const far = (r: Row) => Math.hypot((r[5] - coords.latitude) * 111, (r[6] - coords.longitude) * 111.32 * k);
      rows([...all.list].sort((a, b) => far(a) - far(b)).slice(0, 6).map((r) => ({ slug: r[0], id: r[1], name: r[2], note: `${far(r) < 1 ? `${Math.round(far(r) * 100) * 10}m` : `${far(r).toFixed(1)}km`} · ${r[4]}kW · 근처 ${r[7]}곳` })));
      msg('가까운 순서예요');
    } catch { if (me === turn) msg('충전소 목록을 받지 못했어요. 잠시 뒤 다시 해 주세요'); }
  }, (e) => { if (me === turn) msg(noGeo(e)); }, { timeout: 10_000, maximumAge: 60_000 });
});
$('found').addEventListener('click', async (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-s]');
  if (!b) return;
  msg('불러오는 중이에요');
  try { await choose(b.dataset.r!, b.dataset.s!); $<HTMLDialogElement>('d-set').close(); }
  catch { msg('이 충전소를 열지 못했어요. 다른 충전소를 골라 주세요'); }
});
// ---- 충전 시간 넣기
$('own').addEventListener('click', () => {
  const f = $<HTMLFormElement>('carf');
  const c = car();
  for (const k of ['now', 'target', 'cap'] as const) (f.elements.namedItem(k) as HTMLInputElement).value = String(c[k]);
  ($<HTMLFormElement>('timef').elements.namedItem('typed') as HTMLInputElement).value = String(minutes);
  $('car-msg').textContent = '';
  $<HTMLDialogElement>('d-time').showModal();
});
$('timef').addEventListener('submit', (e) => {
  e.preventDefault();
  picked = '';
  const n = Number(new FormData(e.target as HTMLFormElement).get('typed'));
  cat = topCat(region, station, n, saved.visited); // 새 시간에 갈 수 있는 종류부터 보인다
  setMinutes(n);
  $<HTMLDialogElement>('d-time').close();
});
$('carf').addEventListener('submit', (e) => {
  e.preventDefault();
  const d = new FormData(e.target as HTMLFormElement);
  const v = (k: string) => Number(d.get(k));
  const c: Car = { cap: v('cap'), now: v('now'), target: v('target') };
  if (c.target <= c.now) return void ($('car-msg').textContent = `이미 ${c.now}%예요. 목표를 더 높게 넣어 주세요`);
  saved = { ...saved, car: c };
  save(saved);
  picked = '';
  typed = undefined;
  timeFromCar();
  cat = topCat(region, station, minutes, saved.visited);
  draw();
  $<HTMLDialogElement>('d-time').close();
});

// ---- 시작
const notice = new Notice($('oops'));
// 휴대폰에서 진행 중인 일정이 있으면 언제든 돌아갈 수 있게 한다
try {
  const g = JSON.parse(localStorage.getItem('until80-go') ?? 'null');
  if (g?.session && !g.ended && Date.now() < g.session.endsAt && !inCar) {
    const a = $<HTMLAnchorElement>('trip');
    a.href = `${base}go/`;
    a.textContent = `진행 중인 일정으로 돌아가기 · ${g.place?.name ?? ''}`;
    a.hidden = false;
  }
} catch { /* 저장을 못 읽으면 띄우지 않는다 */ }
// 주소에 충전소가 있으면 바로 열고, 없으면 주변 충전소부터 고르게 한다.
async function route() {
  const q = new URLSearchParams(location.search);
  const [r, s] = [q.get('r'), q.get('s')];
  const left = Number(q.get('left'));
  if (s && Number.isInteger(left) && left >= 1 && left <= 60) going = { station: s, left };
  if (r && s) {
    // 없어진 충전소면 고르는 화면으로 간다.
    try { await open(r, s, false); return drawMap(); } catch { /* 아래로 */ }
  }
  const home = saved.favs[0] ?? saved.chosen;
  const all = await stations();
  const row = all.list.find((x) => x[1] === home?.station) ?? all.list.find((x) => x[1] === EXAMPLE.station) ?? all.list[0];
  await showNear(mine ?? { lat: row[5], lng: row[6] });
  drawMap();
  // 첫 화면은 현위치다. 위치를 못 얻으면 위에서 연 단골이나 예시 둘레가 남는다.
  if (!mine) locate(true);
}
const words = notice.words();
const redraw = () => { if (nearMode()) { if (center) drawNear(center); } else if (region) draw(); };
const drawMap = () => void notice.watch(async () => {
  if (map) return;
  map = await RangeMap.create($('map'), nearMode() ? center : station, { interactive: true, attr: 'bottom-right', onPick: (id) => {
    if (nearMode()) { const h = hits.find((x) => x.row[1] === id); if (h) void pickStation(h.row[0], id); }
    else if (list.some((c) => c.fits && c.place.id === id)) { picked = id; draw(); }
  } });
  redraw();
}, notice.words('map'));
matchMedia('(max-width: 900px)').addEventListener('change', redraw);
addEventListener('popstate', () => void notice.watch(route, words));
void notice.watch(route, words);
