import { describe, expect, it } from 'vitest';
import { toIcs } from '../src/lib/ics';
import { itinerary, type Step } from '../src/lib/itinerary';
import { adjust, start } from '../src/lib/session';
import type { Place } from '../src/lib/types';

const place: Place = { id: 'p', name: '이도커피', cat: 'cafe', lat: 0, lng: 0, ai: 1, menu: [], best: { ai: 'Claude', weeks: 1, quote: '' }, named: [], sum: 1, by: [], of: [4, 4, 4, 4, 4, 4], fresh: false, addr: '', entityUrl: '', questionUrl: '' };
const T0 = Date.parse('2026-12-30T10:00:00+09:00');
const steps = itinerary(start(T0, 24), place, 270, 10);
const ics = toIcs(steps);
const unfold = (s: string) => s.replace(/\r\n[ \t]/g, '');
const all = (s: string, re: RegExp) => [...unfold(s).matchAll(re)].map((m) => m[1]);
const one = (text: string): Step[] => [{ at: T0, kind: 'done', text }];

describe('toIcs', () => {
  it('달력 하나로 감싸고 줄은 모두 CRLF 로 끝난다', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
  });
  it('돌아설 때, 끝날 때, 1시간 제한 셋을 UTC 로 담는다', () => {
    expect(all(ics, /^DTSTART:(.*)\r$/gm)).toEqual(['20261230T011600Z', '20261230T012400Z', '20261230T020000Z']);
    expect(all(ics, /^DTSTAMP:(\d{8}T\d{6}Z)\r$/gm)).toHaveLength(3);
  });
  it('알람은 제때, 제때, 10분 전', () => {
    expect(all(ics, /^TRIGGER:(.*)\r$/gm)).toEqual(['PT0S', 'PT0S', '-PT10M']);
    expect(ics.match(/BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:/g)).toHaveLength(3);
    expect(ics.match(/END:VALARM\r\nEND:VEVENT/g)).toHaveLength(3);
  });
  it('시간을 고쳐 다시 담아도 UID 가 같다', () => {
    const again = toIcs(itinerary(adjust(start(T0, 24), T0 + 60_000, 30), place, 270, 10));
    const uids = all(ics, /^UID:(.*)\r$/gm);
    expect(new Set(uids).size).toBe(3);
    expect(all(again, /^UID:(.*)\r$/gm)).toEqual(uids);
  });
  it('UTC 날짜와 해가 바뀌어도 맞다', () => {
    const s = itinerary(start(Date.parse('2027-01-01T08:40:00+09:00'), 24), place, 270, 10);
    expect(all(toIcs(s), /^DTSTART:(.*)\r$/gm)).toEqual(['20261231T235600Z', '20270101T000400Z', '20270101T004000Z']);
  });
  it('쉼표, 쌍반점, 역슬래시, 줄바꿈을 이스케이프한다', () => {
    expect(unfold(toIcs(one('a,b;c\\d\ne\r\nf')))).toContain('SUMMARY:a\\,b\\;c\\\\d\\ne\\nf\r\n');
  });
  it('글로 다른 일정을 끼워 넣을 수 없다', () => {
    const out = unfold(toIcs(one('x\r\nEND:VEVENT\rBEGIN:VEVENT\u0000\u0007\u2028y')));
    expect(out.match(/^BEGIN:VEVENT/gm)).toHaveLength(1);
    expect(out).not.toMatch(/[\u0000-\u0009\u000b\u000c\u000e-\u001f]/);
  });
  it('75바이트에서 접고 글자를 쪼개지 않는다', () => {
    const text = '아주긴가게이름🥐'.repeat(20);
    const out = toIcs(one(text));
    for (const line of out.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(unfold(out)).toContain(`SUMMARY:${text}\r\n`);
    expect(out).not.toContain('\ufffd');
  });
  it('알릴 것이 없어도 깨지지 않는다', () => {
    expect(toIcs([])).toMatch(/^BEGIN:VCALENDAR\r\n[\s\S]*END:VCALENDAR\r\n$/);
  });
});
