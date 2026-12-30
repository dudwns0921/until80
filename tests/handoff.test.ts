import { describe, expect, it } from 'vitest';
import { decodeGo, encodeGo, type GoState } from '../src/lib/handoff';

const full: GoState = { region: 'seoul-gangnam', station: 'ME174013', place: 'ido-coffee', minutes: 24, stay: 10 };

describe('handoff', () => {
  it.each<GoState>([
    full,
    { region: 'busan', station: 'ME1', minutes: 60, stay: 25 },
    { ...full, place: '레브두-rêve-doux-seoul-songpa' },
    { ...full, place: '이도커피-세종', station: 'ME:17_4.0~1' },
  ])('넣은 값이 그대로 나온다 %o', (s) => {
    const hash = encodeGo(s);
    expect(decodeGo(hash)).toEqual(s);
    expect(decodeGo(`#${hash.replace(/^#/, '')}`)).toEqual(s);
    expect(decodeGo(hash.replace(/^#/, ''))).toEqual(s);
    expect(new URL(`https://x.test/go${hash}`).search).toBe('');
  });
  it('장소가 없으면 place 자체가 없다', () => {
    const { place: _, ...rest } = full;
    expect(decodeGo(encodeGo(rest))).not.toHaveProperty('place');
  });

  const ok = 'r=busan&s=ME1&p=cafe-1&m=24&t=10';
  it('시험에 쓰는 바탕 주소는 읽힌다', () => expect(decodeGo(ok)).not.toBeNull());
  it.each([
    '', '#', '#hello', '{}', '%', '%E0%A4%A',
    ok.replace('r=busan&', ''), ok.replace('s=ME1&', ''), ok.replace('&m=24', ''), ok.replace('&t=10', ''),
    ok.replace('p=cafe-1', 'p='),
    ...['0', '-1', '61', '1e1', '24.5', '024', 'NaN', 'Infinity', '%2024', '0x10', '', '٢٤', '99999999999999999999'].flatMap((n) => [ok.replace('m=24', `m=${n}`), ok.replace('t=10', `t=${n}`)]),
    ok.replace('busan', '../../etc/passwd'), ok.replace('busan', '..'), ok.replace('busan', '%2e%2e%2fmeta'), ok.replace('busan', 'https://evil.test'),
    ok.replace('ME1', '<script>alert(1)</script>'), ok.replace('ME1', '%3Cimg%20src%3Dx%3E'), ok.replace('cafe-1', 'a"onload=1'),
    ok.replace('ME1', 'A%00B'), ok.replace('ME1', 'A%0AB'), ok.replace('ME1', '%FF'), ok.replace('cafe-1', '__proto__'),
    ok.replace('ME1', 'a'.repeat(129)), ok + '&m=30', ok + '&x=1', '#' + ok + '&p=' + 'a'.repeat(100_000),
  ])('깨지거나 나쁜 값은 null: %s', (hash) => {
    expect(decodeGo(hash)).toBeNull();
  });
  it('글이 아닌 값도 null', () => {
    for (const v of [null, undefined, 3, {}]) expect(decodeGo(v as unknown as string)).toBeNull();
  });
  it('읽히지 않을 주소는 만들지 않는다', () => {
    expect(() => encodeGo({ ...full, minutes: 24.5 })).toThrow(RangeError);
    expect(() => encodeGo({ ...full, region: '../x' })).toThrow(RangeError);
  });
});
