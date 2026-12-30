import type { APIRoute } from 'astro';
import { og } from '../../../lib/og';
import { brands } from '../../../lib/pages';
import { asked } from '../../../lib/words';
export const getStaticPaths = () => brands().map(({ name, slug, place: p }) => ({ params: { slug }, props: { o: { top: 'AI가 많이 추천한 브랜드', big: name, line: `${asked(p)}번 물었더니 ${p.sum}번 나왔어요`, dots: [p.sum, asked(p)] as [number, number] } } }));
export const GET: APIRoute = ({ props }) => new Response(new Uint8Array(og(props.o)), { headers: { 'content-type': 'image/png' } });
