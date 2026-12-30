import type { APIRoute } from 'astro';
import { index } from '../lib/regions';

export const GET: APIRoute = () => new Response(JSON.stringify(index()), { headers: { 'content-type': 'application/json' } });
