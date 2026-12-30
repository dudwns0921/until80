/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { itinerary } from '../src/lib/itinerary';
import { start } from '../src/lib/session';
import type { Place } from '../src/lib/types';

const dir = new URL('../public/data/', import.meta.url);

// 자료 형식이 바뀌면 화면보다 먼저 여기서 깨지게 한다.
it('배포할 모든 장소로 일정을 만들 수 있다', () => {
  let n = 0;
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const { places } = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as { places: Place[] };
    for (const p of places) {
      const text = itinerary(start(0, 40), p, 200, 10).map((s) => s.text).join('\n');
      expect(text, `${f} ${p.name}`).not.toMatch(/undefined|\[object|NaN/);
      if (p.menu[0]) expect(text).toContain(p.menu[0].name);
      n++;
    }
  }
  expect(n).toBeGreaterThan(2000);
});
