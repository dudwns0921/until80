import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { esc } from './words';

const dir = join(process.cwd(), 'node_modules/pretendard/dist/public/static');
const font = { fontFiles: [join(dir, 'Pretendard-Bold.otf'), join(dir, 'Pretendard-Medium.otf')], loadSystemFonts: false, defaultFontFamily: 'Pretendard' };
/** 공유 그림. big 은 길이에 맞춰 줄인다. dots 는 [나온 횟수, 물은 횟수] */
export function og(o: { top: string; big: string; line: string; dots?: [number, number] }) {
  const size = Math.max(56, Math.min(128, Math.floor(1000 / Math.max(1, [...o.big].reduce((a, c) => a + (/[ -~]/.test(c) ? 0.56 : 0.9), 0)))));
  const dots = o.dots ? Array.from({ length: o.dots[1] }, (_, i) => `<rect x="${80 + i * 42}" y="448" width="34" height="14" rx="4" fill="${i < o.dots![0] ? '#8ef0a8' : '#33383c'}"/>`).join('') : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" font-family="Pretendard"><rect width="1200" height="630" fill="#0b0c0d"/><text x="80" y="132" font-size="38" font-weight="500" fill="#a7adb2">${esc(o.top)}</text><text x="78" y="300" font-size="${size}" font-weight="700" fill="#f3f4f4">${esc(o.big)}</text><text x="80" y="402" font-size="42" font-weight="700" fill="#8ef0a8">${esc(o.line)}</text>${dots}<text x="80" y="556" font-size="34" font-weight="700" fill="#f3f4f4">80%까지</text><text x="1120" y="556" text-anchor="end" font-size="30" font-weight="500" fill="#a7adb2">출처: GenRank.com</text></svg>`;
  return new Resvg(svg, { font, fitTo: { mode: 'width', value: 800 } }).render().asPng();
}
