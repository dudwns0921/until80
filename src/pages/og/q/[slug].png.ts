import type { APIRoute } from 'astro';
import { og } from '../../../lib/og';
import { questions, questionText } from '../../../lib/pages';
export const getStaticPaths = () => [...questions()].map(([slug, l]) => ({ params: { slug }, props: { o: { top: 'AI에게 물은 말', big: questionText(slug), line: `${l.length}곳 중 ${l.filter((x) => x.need !== undefined && x.need <= 40).length}곳은 급속충전 40분 안에 다녀와요` } } }));
export const GET: APIRoute = ({ props }) => new Response(new Uint8Array(og(props.o)), { headers: { 'content-type': 'image/png' } });
