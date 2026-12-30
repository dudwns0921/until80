import type { APIRoute } from 'astro';
import { brands, byRegion, questions, regionSlug, spots } from '../lib/pages';
import { path } from '../lib/site';
export const GET: APIRoute = ({ site }) => {
  const all = ['', 'found/', 'r/', 'b/', ...[...byRegion().keys()].map((n) => `r/${regionSlug(n)}/`), ...[...questions().keys()].map((q) => `q/${q}/`), ...brands().map((b) => `b/${b.slug}/`), ...spots().map((s) => `p/${s.slug}/`)];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${all.map((u) => `<url><loc>${new URL(path(u), site ?? 'http://localhost:4321').href}</loc></url>`).join('')}</urlset>`, { headers: { 'content-type': 'application/xml' } });
};
