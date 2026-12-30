import type { APIRoute } from 'astro';
import { og } from '../../../lib/og';
import { byRegion, regionSlug } from '../../../lib/pages';
export const getStaticPaths = () => [...byRegion()].map(([name, l]) => ({ params: { slug: regionSlug(name) }, props: { o: { top: '급속충전하는 동안 다녀올 곳', big: name, line: `AI가 추천한 ${l.length}곳 중 ${l.filter((x) => x.need !== undefined && x.need <= 40).length}곳은 40분이면 충분해요` } } }));
export const GET: APIRoute = ({ props }) => new Response(new Uint8Array(og(props.o)), { headers: { 'content-type': 'image/png' } });
