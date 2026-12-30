export type Snap = 'peek' | 'half' | 'full';

/**
 * 지도 앱처럼 움직이는 아래 판. 화면 전체는 구르지 않고 판만 세 높이로 움직인다.
 * 다 펴지기 전에는 판의 어디를 끌어도 판이 움직이고, 다 펴진 뒤에는 안의 글이 구른다.
 * 맨 위에서 다시 끌어내리면 판이 내려간다.
 */
export class Sheet {
  at: Snap = 'half';
  private h = 0;
  /** 안의 글을 다 보이는 데 필요한 판 높이. 짧으면 빈 자리를 남기지 않고 그만큼만 편다 */
  private need = Infinity;
  /**
   * root 에 --sh(지금 높이)와 --half 를 적어 두면 지도 위의 단추가 판을 따라 움직인다.
   * peek 은 접었을 때 보일 높이, top 은 다 폈을 때 위에 남길 자리(px).
   */
  constructor(private root: HTMLElement, private panel: HTMLElement, private roll: HTMLElement, private grab: HTMLElement, private o: { peek: () => number; top: () => number; on: () => boolean }) {
    new ResizeObserver(() => this.to(this.at, false)).observe(root);
    grab.addEventListener('click', () => this.to(this.at === 'half' ? 'full' : 'half'));
    this.drag();
    this.to('half', false);
    // 다 편 채로 글이 바뀌면 높이를 다시 맞춘다
    let due = 0;
    new MutationObserver(() => { if (this.at === 'full' && !due) due = requestAnimationFrame(() => { due = 0; if (this.at === 'full' && !root.classList.contains('dragging')) this.to('full'); }); }).observe(roll, { childList: true, subtree: true, characterData: true });
  }

  size(s: Snap): number {
    const H = this.root.clientHeight, half = Math.round(this.need < H * 0.62 ? this.need : H * 0.5), // 조금만 더 펴면 다 보이는 짧은 글은 처음부터 다 보인다
       full = Math.max(half, Math.min(H - this.o.top(), this.need));
    return Math.round(s === 'full' ? full : s === 'half' ? half : Math.min(this.o.peek(), H * 0.4));
  }

  to(s: Snap, move = true) {
    this.at = s;
    this.panel.dataset.snap = s;
    this.root.classList.toggle('dragging', !move);
    if (!move) requestAnimationFrame(() => requestAnimationFrame(() => this.root.classList.remove('dragging')));
    if (!this.o.on()) { this.root.style.removeProperty('--sh'); return; }
    this.measure();
    this.root.style.setProperty('--half', `${this.size('half')}px`);
    this.set(this.size(s));
    if (s !== 'full') this.roll.scrollTop = 0;
    this.grab.setAttribute('aria-expanded', String(s === 'full'));
    this.grab.setAttribute('aria-label', s === 'half' ? '판 다 펴기' : s === 'full' ? '판 내리기' : '판 올리기');
  }

  private measure() {
    const { roll } = this, y = roll.scrollTop;
    roll.style.flex = 'none';
    this.need = this.panel.scrollHeight;
    roll.style.flex = '';
    roll.scrollTop = y;
  }

  private set(h: number) {
    this.h = h;
    this.root.style.setProperty('--sh', `${h}px`);
  }

  private drag() {
    let y0 = 0, x0 = 0, h0 = 0, mode: '' | 'wait' | 'move' | 'roll' = '';
    let last: [number, number][] = [];
    const begin = (x: number, y: number, el: EventTarget | null) => {
      mode = this.o.on() && !(el as HTMLElement).closest('[data-still],input[type=range]') ? 'wait' : '';
      if (mode) this.measure();
      [x0, y0, h0, last] = [x, y, this.h, [[performance.now(), y]]];
    };
    /** 판을 움직였으면 true */
    const move = (x: number, y: number, grab: boolean): boolean => {
      const dy = y - y0;
      if (mode === 'wait') {
        if (Math.abs(dy) < 2 && Math.abs(x - x0) < 2) return false;
        if (!grab && Math.abs(x - x0) > Math.abs(dy)) mode = 'roll';
        else mode = grab || this.at !== 'full' || (dy > 0 && this.roll.scrollTop <= 0) ? 'move' : 'roll';
      }
      if (mode !== 'move') return false;
      this.root.classList.add('dragging');
      this.set(Math.min(this.size('full'), Math.max(this.size('peek') - 30, h0 - dy)));
      last = [...last.filter(([t]) => performance.now() - t < 90), [performance.now(), y]];
      return true;
    };
    const end = () => {
      if (mode === 'move') {
        const [t, y] = last[0], [t1, y1] = last.at(-1)!;
        const v = t1 > t ? (y1 - y) / (t1 - t) : 0; // 아래로 갈수록 +
        const all: Snap[] = ['peek', 'half', 'full'];
        const near = [...all].sort((a, b) => Math.abs(this.size(a) - this.h) - Math.abs(this.size(b) - this.h))[0];
        const next = v > 0.4 ? all.filter((s) => this.size(s) < this.h).at(-1) : v < -0.4 ? all.find((s) => this.size(s) > this.h) : near;
        this.to(next ?? near);
      }
      mode = '';
    };
    // 손가락: 글이 구르기 전에 막아야 하므로 touch 로 받는다
    this.panel.addEventListener('touchstart', (e) => { if (e.touches.length === 1) begin(e.touches[0].clientX, e.touches[0].clientY, e.target); }, { passive: true });
    this.panel.addEventListener('touchmove', (e) => {
      if (e.touches.length === 1 && move(e.touches[0].clientX, e.touches[0].clientY, this.grab.contains(e.target as Node)) && e.cancelable) e.preventDefault();
    }, { passive: false });
    this.panel.addEventListener('touchend', end);
    this.panel.addEventListener('touchcancel', end);
    // 마우스: 손잡이만 끈다
    let slid = false;
    this.grab.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') { slid = false; begin(e.clientX, e.clientY, e.target); this.grab.setPointerCapture(e.pointerId); } });
    this.grab.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && mode && move(e.clientX, e.clientY, true)) slid = true; });
    this.grab.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') end(); });
    this.grab.addEventListener('click', (e) => { if (slid) { e.stopImmediatePropagation(); slid = false; } }, true);
  }
}
