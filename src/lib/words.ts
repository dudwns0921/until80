/** 화면 문장에 쓰는 도구. HTML 로 넣는 자료 값은 모두 esc 를 거친다. */
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const NO_FINAL = new Set(['ChatGPT', 'Claude', 'Gemini']);
/** 이/가 */
export function subject(name: string): string {
  const c = name.charCodeAt(name.length - 1);
  const final = !NO_FINAL.has(name) && c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 > 0;
  return `${name}${final ? '이' : '가'}`;
}
/** 자료의 by, of 순서 */
export const AI_NAMES = ['Claude', 'Gemini', 'ChatGPT', '구글 AI 개요', '네이버 AI탭', '네이버 AI 브리핑'];
export const asked = (p: { of: number[] }) => p.of.reduce((a, b) => a + b, 0);
export const weekText = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일 주`;
};
/** GenRank 상세 페이지만 허용한다 */
export const questionPage = (slug: string) => `https://www.genrank.com/ko-kr/q/${slug}`;
export const genrank = (url: string) => (url.startsWith('https://www.genrank.com/') ? url : 'https://www.genrank.com/ko-kr');

type Point = { name: string; lat: number; lng: number };
// 쉼표와 빗금은 카카오맵 주소에서 칸을 나누는 글자다.
const point = (p: Point) => `${encodeURIComponent(p.name.replace(/[,/]/g, ' '))},${p.lat},${p.lng}`;
export const kakaoWalk = (from: Point, to: Point) => `https://map.kakao.com/link/by/walk/${point(from)}/${point(to)}`;
export const openCheck = (name: string, addr: string) =>
  `https://map.naver.com/p/search/${encodeURIComponent(`${addr.split(' ').slice(0, 2).join(' ')} ${name}`.trim())}`;
