import 'maplibre-gl/dist/maplibre-gl.css';
import { esc } from '../lib/words';
import { RangeMap } from './map';

/** 장소 페이지의 작은 지도. 화면에 들어올 때만 받고, 못 받으면 까닭을 적는다. */
const el = document.getElementById('mini');
const ll = (s: string) => { const [lat, lng] = s.split(',').map(Number); return { lat, lng }; };
if (el) new IntersectionObserver(async ([e], ob) => {
  if (!e.isIntersecting) return;
  ob.disconnect();
  const { car, at, name, walk } = el.dataset as Record<string, string>;
  const box = document.createElement('div');
  box.className = 'gl';
  el.append(box);
  const [a, b] = [ll(car), ll(at)];
  try {
    const map = await RangeMap.create(box, a, { interactive: false, attr: 'bottom-right' });
    map.show(a, 0, [{ id: 'p', ...b, state: 'sel', above: b.lat > a.lat, html: `${esc(name.length > 14 ? `${name.slice(0, 13)}…` : name)}<small>${walk}분</small>`, label: `${name}, 충전소에서 걸어서 약 ${walk}분` }], { top: 56, right: 90, bottom: 56, left: 90 });
    el.querySelector('p')?.remove();
  } catch {
    box.remove();
    el.querySelector('p')!.textContent = '지도를 못 받았어요. 아래 카카오맵 길 찾기를 써 주세요';
  }
}, { rootMargin: '200px' }).observe(el);
