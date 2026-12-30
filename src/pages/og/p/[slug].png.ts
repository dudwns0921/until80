import type { APIRoute } from 'astro';
import { og } from '../../../lib/og';
import { spots } from '../../../lib/pages';
import { CAT_NAME } from '../../../lib/pick';
import { asked } from '../../../lib/words';
export const getStaticPaths = () => spots().map(({ slug, place: p, region, need }) => ({ params: { slug }, props: { o: { top: `${region} · ${CAT_NAME[p.cat]} · AI가 ${asked(p)}번 중 ${p.sum}번 추천`, big: p.name, line: need === undefined ? '가까운 급속충전기가 없어요' : `급속충전 ${need}분이면 다녀와요`, dots: [p.sum, asked(p)] as [number, number] } } }));
export const GET: APIRoute = ({ props }) => new Response(new Uint8Array(og(props.o)), { headers: { 'content-type': 'image/png' } });
