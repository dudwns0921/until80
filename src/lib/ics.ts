import type { Step } from './itinerary';

/** 알람을 거는 단계와 울리는 때 */
const TRIGGER: Partial<Record<Step['kind'], string>> = { turnback: 'PT0S', done: 'PT0S', limit: '-PT10M' };

const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');

const escapeText = (s: string) =>
  s
    .replace(/\r\n|[\r\n\u2028\u2029]/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
    .replace(/[\\;,]/g, '\\$&')
    .replace(/\n/g, '\\n');

/** 한 줄은 75바이트까지(RFC 5545 3.1). 이어지는 줄은 빈칸으로 시작한다. */
function fold(line: string): string {
  const bytes = new TextEncoder();
  let out = '';
  let used = 0;
  for (const ch of line) {
    const n = bytes.encode(ch).length;
    if (used + n > 75) {
      out += '\r\n ';
      used = 1;
    }
    out += ch;
    used += n;
  }
  return out;
}

export function toIcs(steps: Step[]): string {
  const stamp = utc(Date.now());
  // 시간을 고쳐도 출발(=시작) 시각은 같으므로, 다시 담으면 같은 일정으로 덮이게 UID 에 쓴다.
  const base = (steps.find((s) => s.kind === 'limit') ?? steps[0])?.at;
  const events = steps.flatMap((s) => {
    const trigger = TRIGGER[s.kind];
    if (!trigger) return [];
    const text = escapeText(s.text);
    return [
      'BEGIN:VEVENT',
      `UID:${base}-${s.kind}@until80`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${utc(s.at)}`,
      `SUMMARY:${text}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${text}`,
      `TRIGGER:${trigger}`,
      'END:VALARM',
      'END:VEVENT',
    ];
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//until80//KO', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR']
    .map((l) => `${fold(l)}\r\n`)
    .join('');
}
