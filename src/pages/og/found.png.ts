import type { APIRoute } from 'astro';
import { og } from '../../lib/og';
import { facts } from '../../lib/pages';
export const GET: APIRoute = () => { const f = facts(); return new Response(new Uint8Array(og({ top: `AI가 추천한 전국 식당 ${f.food.toLocaleString('ko-KR')}곳에 충전 시간을 대 보니`, big: '10분 더 충전하면', line: `갈 수 있는 식당이 ${f.thirty.toLocaleString('ko-KR')}곳에서 ${f.forty.toLocaleString('ko-KR')}곳으로` })), { headers: { 'content-type': 'image/png' } }); };
