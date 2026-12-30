import type { Map as GlMap, Marker, StyleSpecification } from 'maplibre-gl';

type LL = { lat: number; lng: number };
export type Pin = LL & { id: string; html: string; state: 'sel' | 'ok' | 'no'; above: boolean; label: string };
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const kx = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);
const circle = (c: LL, r: number) => ({
  type: 'Feature' as const, properties: {},
  geometry: { type: 'Polygon' as const, coordinates: [Array.from({ length: 73 }, (_, i) => [c.lng + (r * Math.cos((i * Math.PI) / 36)) / kx(c.lat), c.lat + (r * Math.sin((i * Math.PI) / 36)) / 111000])] },
});
/** 어두운 바탕 지도. 길 이름만 남기고 색을 앱에 맞춘다. */
async function style(): Promise<StyleSpecification> {
  const res = await fetch('https://tiles.openfreemap.org/styles/dark', { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`map style ${res.status}`);
  const s = await res.json();
  s.layers = s.layers.filter((l: any) => !/^(place_|boundary|road_oneway|highway_name_motorway)/.test(l.id));
  for (const l of s.layers) {
    const p = (l.paint ??= {});
    if (l.id === 'background') p['background-color'] = '#17191b';
    else if (l.id === 'water') p['fill-color'] = '#0f1a20';
    else if (l.id === 'building') Object.assign(p, { 'fill-color': '#1f2225', 'fill-outline-color': '#272b2e' });
    else if (/park|wood/.test(l.id)) p['fill-color'] = '#18201b';
    else if (/^highway_(path|minor)$/.test(l.id)) p['line-color'] = '#34393d';
    else if (/highway_major_(inner|subtle)/.test(l.id)) p['line-color'] = '#454b50';
    else if (l.type === 'symbol') {
      l.layout['text-field'] = ['get', 'name'];
      Object.assign(p, { 'text-color': '#7d848a', 'text-halo-color': '#17191b' });
    }
  }
  return s;
}

/** 값이 바뀌는 동안 from 에서 to 로 부드럽게 옮긴다. 새로 시작하면 앞의 것은 멈춘다. */
function tween(ms: number, step: (k: number) => void): () => void {
  if (calm()) { step(1); return () => {}; }
  let id = 0;
  const t0 = performance.now();
  const f = (t: number) => {
    const k = Math.min(1, Math.max(0, (t - t0) / ms));
    step(1 - (1 - k) ** 3);
    if (k < 1) id = requestAnimationFrame(f);
  };
  id = requestAnimationFrame(f);
  return () => cancelAnimationFrame(id);
}

export class RangeMap {
  private pins = new Map<string, { m: Marker; el: HTMLButtonElement; above: boolean; at?: number }>();
  private order: string[] = [];
  private zoom = 0;
  private car?: Marker;
  private r = 0;
  private home = '';
  private me?: Marker;
  private stopRing = () => {};
  private constructor(private map: GlMap, private gl: typeof import('maplibre-gl'), private onPick: (id: string) => void) {}

  static async create(el: HTMLElement, at: LL, o: { interactive: boolean; attr: 'bottom-right' | 'top-right'; onPick?: (id: string) => void }): Promise<RangeMap> {
    const [gl, s] = await Promise.all([import('maplibre-gl'), style()]);
    const map = new gl.Map({ container: el, style: s, center: [at.lng, at.lat], zoom: 15.2, attributionControl: false, interactive: o.interactive, dragRotate: false, pitchWithRotate: false, touchPitch: false, localIdeographFontFamily: "'Pretendard Variable', 'Apple SD Gothic Neo', sans-serif" });
    map.addControl(new gl.AttributionControl({ compact: false }), o.attr);
    map.touchZoomRotate.disableRotation();
    await new Promise<void>((ok, no) => {
      const timer = setTimeout(() => no(new Error('map timeout')), 15_000);
      map.once('load', () => { clearTimeout(timer); ok(); });
    });
    map.addSource('ring', { type: 'geojson', data: circle(at, 1) });
    map.addSource('dots', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'ring-fill', type: 'fill', source: 'ring', paint: { 'fill-color': '#8ef0a8', 'fill-opacity': 0.07 } });
    map.addLayer({ id: 'ring-line', type: 'line', source: 'ring', paint: { 'line-color': '#8ef0a8', 'line-width': 1.5, 'line-opacity': 0.7 } });
    map.addLayer({ id: 'dots', type: 'circle', source: 'dots', paint: { 'circle-radius': ['case', ['==', ['get', 's'], 'sel'], 7, 5], 'circle-color': ['match', ['get', 's'], 'sel', '#ffffff', 'no', '#a7adb2', '#8ef0a8'], 'circle-stroke-width': 2, 'circle-stroke-color': '#0b0c0d' } });
    // 두 손가락으로 지도를 키울 때 화면 전체가 커지지 않게 한다. iOS Safari 는 touch-action 만으로 막히지 않는다
    for (const k of ['gesturestart', 'gesturechange']) el.addEventListener(k, (e) => e.preventDefault(), { passive: false });
    new ResizeObserver(() => map.resize()).observe(el);
    const me = new RangeMap(map, gl, o.onPick ?? (() => {}));
    map.on('zoomend', () => me.tidy());
    return me;
  }

  private set(id: string, data: any) {
    (this.map.getSource(id) as any)?.setData(data);
  }

  /** 내 자리만 찍는다. 원은 그대로 둔다. */
  spot(me?: LL) {
    this.me?.remove();
    this.me = undefined;
    if (!me) return;
    const el = document.createElement('div');
    el.className = 'me';
    this.me = new this.gl.Marker({ element: el }).setLngLat([me.lng, me.lat]).addTo(this.map);
  }

  /** 지금 돌아올 수 있는 원과 내 자리. 1초마다 불러도 된다. */
  live(at: LL, radius: number, me?: LL, warn = false) {
    this.stopRing();
    this.r = radius;
    this.set('ring', radius < 1 ? { type: 'FeatureCollection', features: [] } : circle(at, radius));
    const color = warn ? '#ffb545' : '#8ef0a8';
    this.map.setPaintProperty('ring-line', 'line-color', color);
    this.map.setPaintProperty('ring-fill', 'fill-color', color);
    if (!me) { this.me?.remove(); this.me = undefined; return; }
    if (!this.me) {
      const el = document.createElement('div');
      el.className = 'me';
      this.me = new this.gl.Marker({ element: el }).setLngLat([me.lng, me.lat]).addTo(this.map);
    }
    this.me.setLngLat([me.lng, me.lat]);
    this.me.getElement().classList.toggle('warn', warn);
  }

  /**
   * 이름표가 서로 겹치지 않게 위, 아래, 옆 순서로 자리를 잡고, 자리가 없으면 점만 남긴다.
   * 자리는 확대 정도와 장소만으로 정한다. 화면 어디에 있는지는 보지 않으므로, 지도를 끌거나 다른 곳에 갔다 와도 그대로다.
   * pins 는 중요한 순서로 들어 있고, 고른 곳은 점으로 줄이지 않는다.
   */
  private tidy(again = false) {
    const zoom = Math.floor(this.map.getZoom() * 2) / 2;
    if (zoom !== this.zoom) again = true;
    this.zoom = zoom;
    const px = (512 * 2 ** zoom) / 360;
    const xy = ({ lat, lng }: LL) => [lng * px, (-Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180 * px) / Math.PI];
    type R = [number, number, number, number];
    type At = [number, number];
    const cut = (a: R, b: R) => a[0] < b[2] + 4 && b[0] < a[2] + 4 && a[1] < b[3] + 4 && b[1] < a[3] + 4;
    const taken: R[] = [];
    if (this.car) { const [x, y] = xy(this.car.getLngLat()); taken.push([x - 22, y - 22, x + 22, y + 22]); }
    const all = this.order.flatMap((id) => this.pins.get(id) ?? []).map((pin) => {
      // 점으로 줄인 것도 이름표의 크기로 잰다
      const dot = pin.el.classList.contains('dot');
      pin.el.classList.remove('dot');
      const w = pin.el.offsetWidth, h = pin.el.offsetHeight;
      pin.el.classList.toggle('dot', dot);
      const [x, y] = xy(pin.m.getLngLat());
      const up = -h / 2 - 10, down = h / 2 + 10;
      const spots: At[] = [[0, pin.above ? up : down], [0, pin.above ? down : up], [w / 2 + 12, 0], [-w / 2 - 12, 0], [w / 2, up], [-w / 2, up], [w / 2, down], [-w / 2, down]];
      return { pin, spots, box: ([a, b]: At): R => [x + a - w / 2, y + b - h / 2, x + a + w / 2, y + b + h / 2], sel: pin.el.classList.contains('sel') };
    });
    // 글이 바뀌어도 지금 자리로 괜찮으면 옮기지 않는다
    if (!again) {
      const now = all.flatMap(({ pin, spots, box }) => (pin.at! >= 0 ? [box(spots[pin.at!])] : []));
      again = all.some((a) => a.pin.at === undefined || (a.sel && a.pin.at < 0)) || now.some((a, i) => taken.some((b) => cut(a, b)) || now.slice(i + 1).some((b) => cut(a, b)));
    }
    for (const { pin, spots, box, sel } of all) {
      if (again) {
        pin.at = spots.findIndex((s) => !taken.some((b) => cut(box(s), b)));
        if (pin.at < 0 && sel) pin.at = 0;
        if (pin.at >= 0) taken.push(box(spots[pin.at]));
      }
      pin.el.classList.toggle('dot', pin.at! < 0);
      pin.m.setOffset(pin.at! < 0 ? [0, 0] : spots[pin.at!]);
    }
  }

  /** fit 은 지도 위를 가리는 판을 뺀 여백 */
  show(at: LL, radius: number, pins: Pin[], fit: { top: number; right: number; bottom: number; left: number }, car = true) {
    const home = `${car ? '' : 'near:'}${at.lat},${at.lng}`;
    if (home !== this.home) {
      const first = !this.home;
      this.home = home;
      this.r = 0;
      if (!car) { this.car?.remove(); this.car = undefined; }
      else if (!this.car) {
        const el = document.createElement('div');
        el.className = 'car';
        el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 5 13.5h5.5L10 22l8.5-12H13z"/></svg>';
        this.car = new this.gl.Marker({ element: el }).setLngLat([at.lng, at.lat]).addTo(this.map);
      }
      this.car?.setLngLat([at.lng, at.lat]);
      const b = new this.gl.LngLatBounds([at.lng, at.lat], [at.lng, at.lat]);
      for (const p of pins) b.extend([p.lng, p.lat]);
      const pad = 260;
      b.extend([at.lng - pad / kx(at.lat), at.lat - pad / 111000]).extend([at.lng + pad / kx(at.lat), at.lat + pad / 111000]);
      this.map.fitBounds(b, { padding: fit, maxZoom: 16, duration: first || calm() ? 0 : 900 });
    }
    this.stopRing();
    const from = this.r;
    this.stopRing = tween(450, (k) => { this.r = from + (radius - from) * k; this.set('ring', this.r < 1 ? { type: 'FeatureCollection', features: [] } : circle(at, this.r)); });

    const keep = new Set(pins.map((p) => p.id));
    for (const [id, { m }] of this.pins) if (!keep.has(id)) { m.remove(); this.pins.delete(id); }
    for (const p of pins) {
      let x = this.pins.get(p.id);
      if (!x) {
        const el = document.createElement('button');
        el.type = 'button';
        el.innerHTML = '<span></span>';
        el.addEventListener('click', () => this.onPick(p.id));
        x = { el, above: p.above, m: new this.gl.Marker({ element: el, anchor: 'center', subpixelPositioning: true }).setLngLat([p.lng, p.lat]).addTo(this.map) };
        this.pins.set(p.id, x);
      }
      x.el.classList.add('pin');
      for (const c of ['sel', 'ok', 'no']) x.el.classList.toggle(c, c === p.state);
      x.el.setAttribute('aria-label', p.label);
      const span = x.el.firstElementChild!;
      if (span.innerHTML !== p.html) span.innerHTML = p.html;
    }
    this.set('dots', { type: 'FeatureCollection', features: pins.map((p) => ({ type: 'Feature', properties: { s: p.state }, geometry: { type: 'Point', coordinates: [p.lng, p.lat] } })) });
    const same = this.order.length === pins.length && pins.every((p) => this.order.includes(p.id));
    this.order = pins.map((p) => p.id);
    this.tidy(!same);
  }
}
