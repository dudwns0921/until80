import { CAT_NAME, type Cat, type Choice, ROOMY_MIN } from '../lib/pick';
import { far, weekly, type Hit, type Row } from '../lib/nearby';
import { AI_NAMES, asked, esc, genrank, questionPage, weekText } from '../lib/words';
import type { Place } from '../lib/types';

/** 주변 충전소 목록 */
export const nearHtml = (hits: Hit[], favs: readonly string[] = [], away = true) =>
  hits.map(({ row, m }) => `<li><button type="button" data-r="${esc(row[0])}" data-s="${esc(row[1])}"><b>${esc(row[2])}</b><i>${row[4]}kW</i><small>${favs.includes(row[1]) ? '<em>단골</em> ' : ''}${away ? `${far(m)} · ` : ''}${esc(row[8])}${row[7] > 1 ? ` 등 AI 추천 ${row[7]}곳` : ', AI 추천'}</small></button><a href="${esc(questionPage(row[9]))}" target="_blank" rel="noopener" aria-label="${esc(row[8])} 추천이 나온 GenRank.com 질문">AI 답변</a></li>`).join('');

/** 매주 달라지는 줄. 누르면 그 충전소에서 새로 나온 곳을 바로 보인다 */
export function weeklyHtml(w: ReturnType<typeof weekly>): string {
  if (!w) return '';
  const [slug, id, name, , , , , , , , n, place, title]: Row = w.row;
  return `<button type="button" data-r="${esc(slug)}" data-s="${esc(id)}" data-p="${esc(place)}"><small>${w.fav ? '단골 충전소에 ' : ''}이번 주 새로 나온 곳</small><b>${esc(title)}${n > 1 ? ` 외 ${n - 1}곳` : ''}</b><i>${w.fav ? '' : `${far(w.m)} 거리 `}${esc(name)} 근처</i></button>`;
}

/** 막대 한 묶음이 AI 하나, 한 칸이 한 번 물은 것이다. 많이 말한 AI 부터 놓는다. */
export const tallyHtml = (p: Place) => `<span>AI에게 ${asked(p)}번 물었더니 <b>${p.sum}번</b> 나왔어요</span><i aria-hidden="true">${p.by.map((n, k) => [n, p.of[k]]).sort((a, b) => b[0] - a[0]).map(([n, of]) => `<u>${Array.from({ length: of }, (_, k) => `<s class="${k < n ? 'on' : ''}"></s>`).join('')}</u>`).join('')}</i>`;
/** AI마다 몇 번 나왔는지 */
export const eachHtml = (p: Place) => AI_NAMES.map((n, k) => [n, p.by[k], p.of[k]] as const).sort((a, b) => b[1] - a[1]).map(([n, v, of]) => `<li class="${v ? '' : 'none'}">${esc(n)}<b>${of}번 중 ${v}번</b></li>`).join('');

/** 빌드할 때와 브라우저에서 같은 글을 만든다. 첫 HTML 에 답이 들어 있어야 한다. */
export function pickHtml(c: Choice | undefined, cat: Cat, minutes: number): string {
  if (!c?.fits) {
    const none = `${cat === 'cafe' ? '카페가' : cat === 'dining' ? '식당이' : '곳이'}`;
    return `<h1>이번엔<br>차에서 쉬세요</h1><p class="t">${minutes}분 안에 다녀올 ${none} 없어요</p>`;
  }
  const n = c.place.name.length;
  return `${c.place.brand ? '<p class="fresh chain">브랜드 추천 · 가까운 매장</p>' : c.place.fresh ? '<p class="fresh">지난주 답에는 없던 곳</p>' : ''}<h1 class="${n > 14 ? 'xs' : n > 9 ? 'sm' : ''}">${esc(c.place.name)}</h1><p class="t">걸어서 약 ${c.walk}분 · ${c.stay}분 머물고<br><b>${c.spare}분 남기고</b> 돌아와요${c.spare < ROOMY_MIN ? '. 빠듯해요' : ''}</p>`;
}

export function sayHtml(c: Choice | undefined, cat: Cat, week: string): string {
  if (!c) return `<p class="w">이 충전소 둘레 540m 안에는 AI가 추천한 ${CAT_NAME[cat]} 자료가 없어요</p>`;
  if (!c.fits) return `<p class="w">가장 빨리 다녀올 수 있는 곳은 <b>${esc(c.place.name)}</b></p><p class="q">충전이 ${c.walk * 2 + c.stay + 2}분 이상이면 돼요</p>`;
  const { best, menu, brand, entityUrl, questionUrl } = c.place;
  const say = best.quote
    ? `<blockquote class="q">“${esc(best.quote)}”</blockquote><p class="w by">${esc(best.ai)}의 말</p>`
    : `<p class="q">${menu[0] ? `답변에 나온 메뉴는 ${esc(menu.slice(0, 2).map((m) => m.name).join(', '))}` : brand ? '이 매장이 아니라 브랜드를 추천한 거예요' : '이름만 말하고 까닭은 적지 않았어요'}</p>`;
  return `<button class="tally" type="button" data-tally>${tallyHtml(c.place)}</button>${say}
<p class="src"><a href="${esc(genrank(entityUrl))}" target="_blank" rel="noopener">GenRank 기록</a><a href="${esc(genrank(questionUrl))}" target="_blank" rel="noopener">AI 답변 원문</a></p><p class="cite">출처: GenRank.com · ${weekText(week)}</p>`;
}
