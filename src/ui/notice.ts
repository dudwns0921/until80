/**
 * 느림, 끊김, 빈 결과를 화면에 알린다.
 * 3초가 지나면 "오래 걸려요", 10초가 지나거나 끊기면 "못 받았어요" 와 다시 해 보기.
 */
export const SLOW_MS = 3_000;
export const FAIL_MS = 10_000;

export class Notice {
  constructor(private el: HTMLElement) {}
  /** 문구는 HTML 의 #oops 에 data-slow, data-fail, data-map-slow, data-map-fail 로 적혀 있다 */
  words(of?: 'map') { const d = this.el.dataset; return of ? { slow: d.mapSlow!, fail: d.mapFail! } : { slow: d.slow!, fail: d.fail! }; }
  hide() { this.el.hidden = true; this.el.replaceChildren(); }
  say(text: string, retry?: () => void) {
    this.el.replaceChildren(text);
    if (retry) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sub';
      b.textContent = '다시 해 보기';
      b.addEventListener('click', () => { this.hide(); retry(); });
      this.el.append(b);
    }
    this.el.hidden = false;
  }
  /** 일을 하는 동안 지켜본다. 실패하면 알리고 undefined 를 준다. */
  async watch<T>(work: () => Promise<T>, words: { slow: string; fail: string }): Promise<T | undefined> {
    const slow = setTimeout(() => this.say(words.slow), SLOW_MS);
    try {
      const v = await work();
      this.hide();
      return v;
    } catch {
      this.say(words.fail, () => void this.watch(work, words));
      return undefined;
    } finally {
      clearTimeout(slow);
    }
  }
}

export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(FAIL_MS) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json() as Promise<T>;
}
