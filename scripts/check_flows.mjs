// 휴대폰만으로, 또 차의 QR 로 이어서 처음부터 끝까지 눌러 본다. 쓰는 법: node scripts/check_flows.mjs [주소] [그림 폴더]
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
const base = process.argv[2] ?? 'http://localhost:4321/';
const out = process.argv[3] ?? '/tmp/flows';
mkdirSync(out, { recursive: true });
const c = spawn(process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + mkdtempSync(tmpdir() + '/u80f-'), '--enable-unsafe-swiftshader', 'about:blank']);
const url = await new Promise((r) => { let b = ''; c.stderr.on('data', (d) => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) r(m[0]); }); });
const ws = new WebSocket(url);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const wait = new Map(), errs = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') errs.get(m.sessionId)?.push(m.params.exceptionDetails.exception?.description?.slice(0, 160)); wait.get(m.id)?.(m.result ?? m.error); wait.delete(m.id); };
const S = (method, params = {}, sessionId) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params, sessionId })); });
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;

async function phone(name, fn, { geo = true } = {}) {
  const { browserContextId } = await S('Target.createBrowserContext');
  if (geo) await S('Browser.grantPermissions', { permissions: ['geolocation'], browserContextId });
  const { targetId } = await S('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId: x } = await S('Target.attachToTarget', { targetId, flatten: true });
  errs.set(x, []);
  await S('Runtime.enable', {}, x); await S('Page.enable', {}, x); await S('Network.enable', {}, x);
  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 664, deviceScaleFactor: 2, mobile: true }, x);
  await S('Emulation.setFocusEmulationEnabled', { enabled: true }, x);
  if (geo) await S('Emulation.setGeolocationOverride', { latitude: 37.5436, longitude: 127.0446, accuracy: 10 }, x);
  const ev = async (e) => { const r = await S('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true, userGesture: true }, x); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.slice(0, 200)); return r.result?.value; };
  const until = async (e, what = e) => { for (let i = 0; i < 40; i++) { try { if (await ev(e)) return; } catch { /* 넘어가는 중 */ } await nap(250); } throw new Error(what); };
  const p = {
    ev, until, S: (m, a) => S(m, a, x),
    go: async (path = '') => { await S('Page.navigate', { url: base + path }, x); await nap(500); },
    tap: async (s) => { await until(`!!document.querySelector(${JSON.stringify(s)})`, s + ' 없음'); await ev(`document.querySelector(${JSON.stringify(s)}).click()`); await nap(700); },
    text: (re, s = 'main') => until(`${re}.test(document.querySelector(${JSON.stringify(s)})?.innerText)`, `${s} 에 ${re} 없음`),
    shot: async (n) => writeFileSync(`${out}/${name}-${n}.png`, Buffer.from((await S('Page.captureScreenshot', { format: 'png' }, x)).data, 'base64')),
    // 판 바닥의 단추가 화면 안에 다 보이고 무엇에도 가리지 않는다. 목록의 화살표는 한 줄로 선다
    looks: async () => ev(`{const w=[...document.querySelectorAll('.foot button,.foot a,#go')].filter(e=>e.checkVisibility()&&!e.closest('dialog'));for(const e of w){const r=e.getBoundingClientRect();if(r.bottom>innerHeight||r.height<44||![.1,.5,.9].every(k=>e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height*k))))throw new Error('가려진 단추 '+e.textContent)}const q=[...document.querySelectorAll('.rows>*')].map(e=>{const s=getComputedStyle(e);return s.paddingLeft+s.paddingRight+e.getBoundingClientRect().left+e.getBoundingClientRect().right});if(new Set(q).size>1)throw new Error('목록 줄이 어긋난다 '+q)}`),
    shift: async (n) => { await ev(`{const k='until80-go',t=JSON.parse(localStorage.getItem(k));t.openedAt-=${n}*6e4;if(t.session){t.session.startedAt-=${n}*6e4;t.session.endsAt-=${n}*6e4}localStorage.setItem(k,JSON.stringify(t));setTimeout(()=>location.reload(),50)}`); await nap(900); },
  };
  try { await fn(p); if (errs.get(x).length) throw new Error('콘솔 오류 ' + errs.get(x)); console.log('ok', name); } catch (e) { bad++; console.log('NG', name, e.message); await p.shot('NG').catch(() => {}); }
  await S('Target.disposeBrowserContext', { browserContextId });
}
const pickNear = async (p) => { await p.go(); await p.text('/가까운 .*순서/'); await p.tap('#chargers button'); await p.until(`document.querySelector('#home').dataset.mode==='rec'`); };
const setTime = async (p, m) => { await p.tap('#own'); await p.ev(`document.querySelector('#timef input').value='${m}';document.querySelector('#timef .btn').click()`); await nap(700); };
const GO = 'go/#' + new URLSearchParams({ r: 'jeonju', s: 'CV003009', p: '차경-jeonju', m: '24', t: '10' });
const ends = `JSON.parse(localStorage.getItem('until80-go')).session.endsAt`;

const flows = [
  ['단독-처음부터-끝까지', async (p) => {
    await pickNear(p); await setTime(p, 48); await p.text('/48분/'); await p.looks(); await p.shot('1');
    await p.text('/출발하기/', '#go'); await p.tap('#go'); await p.text('/충전을 시작하셨나요/'); await p.looks();
    await p.tap('[data-ago="0"]'); await p.text('/돌아설 때까지/'); await p.looks(); await p.shot('2');
    await p.tap('[data-mark=arrive]'); await p.text('/지금 돌아설게요/'); await p.looks();
    await p.tap('[data-mark=turnback]'); await p.text('/돌아가는 중/'); await p.looks();
    await p.tap('[data-mark=car]'); await p.text('/차에 도착했어요/'); await p.shift(50); await p.text('/충전이 끝났어요/'); await p.looks(); await p.shot('3');
    await p.ev(`document.querySelector('#note input').value='줄이 짧았어요';document.querySelector('.foot .btn').click()`);
    await p.until(`!!document.querySelector('#home')`, '처음 화면으로 안 돌아왔다');
    if (!(await p.ev(`JSON.stringify(localStorage).includes('줄이 짧았어요')`))) throw new Error('한 줄이 저장되지 않았다');
  }],
  ['단독-위치-거절', async (p) => {
    await p.go(); await p.until(`document.querySelectorAll('#chargers button').length>0`); await p.tap('#search');
    await p.ev(`{const f=document.querySelector('#find');f.value='판교역';f.dispatchEvent(new Event('input',{bubbles:true}))}`);
    await p.until(`/판교/.test(document.querySelector('#found').innerText)`, '검색이 안 된다'); await p.tap('#found button'); await p.until(`document.querySelector('#home').dataset.mode==='rec'`); await p.looks();
  }, { geo: false }],
  ['단독-배터리로-계산', async (p) => { await pickNear(p); await p.tap('#own'); await p.ev(`document.querySelector('#carf [name=now]').value='60';document.querySelector('#carf .sub').click()`); await p.text('/넣은 배터리 60%/', '#carline'); await p.looks(); }],
  ['단독-갈-곳-없음', async (p) => { await p.go('?r=seoul-seongdong&s=HE240091'); await p.until(`document.querySelector('#home').dataset.mode==='rec'`); await setTime(p, 5); await p.text('/쉬세요/', '#pick'); await p.shot('1'); await p.looks(); }],
  ['단독-단골과-가본곳', async (p) => {
    await pickNear(p); await p.tap('#star'); const a = await p.ev(`document.querySelector('#pick h1').innerText`); await p.tap('#been');
    if (a === await p.ev(`document.querySelector('#pick h1').innerText`)) throw new Error('가 본 곳이 그대로 나온다');
    await p.tap('#undo'); await p.tap('#other'); await p.until(`document.querySelector('#home').dataset.mode==='near'`);
  }],
  ['일정-중-다른-곳', async (p) => {
    await p.go(GO); await p.tap('[data-ago="0"]'); const e = await p.ev(ends); await p.tap('.rows a'); await p.until(`document.querySelector('#home')?.dataset.mode==='rec'`); await p.looks();
    await p.until(`!document.querySelector('#trip').hidden`, '돌아가기 줄이 없다'); await p.tap('#next'); await p.tap('#go'); await p.text('/돌아설 때까지|쉬세요|돌아서세요/');
    if (Math.abs((await p.ev(ends)) - e) > 1000) throw new Error('충전 끝 시각이 바뀌었다');
  }],
  ['일정-그만하기', async (p) => { await p.go(GO); await p.tap('[data-ago="0"]'); await p.tap('[data-stop]'); await p.tap('#d-stop [data-close]'); await p.text('/돌아설 때까지/'); await p.tap('[data-stop]'); await p.shot('1'); await p.tap('#stop-yes'); await p.until(`!!document.querySelector('#home')&&document.querySelector('#trip').hidden`, '그만한 일정이 남아 있다'); }],
  ['일정-늦게-누름', async (p) => { await p.go(GO); await p.text('/충전을 시작/'); await p.shift(6); await p.text('/언제 꽂으셨어요/'); await p.looks(); await p.tap('[data-ago="5"]'); await p.text('/돌아설 때까지/'); }],
  ['일정-시간-고치기', async (p) => { await p.go(GO); await p.tap('[data-fix]'); await p.ev(`document.querySelector('#fix input').value='20';document.querySelector('#fix .btn').click()`); await p.text('/충전은 (19|20)분 남았어요/'); }],
  ['일정-저절로-넘어감', async (p) => { await p.go(GO); await p.tap('[data-ago="0"]'); await p.shift(15.5); await p.text('/돌아설 때까지|돌아서세요/'); await p.shift(1); await p.text('/지금 돌아서세요/'); await p.looks(); await p.shot('1'); await p.tap('[data-mark=car]'); await p.text('/차에 도착했어요/'); await p.looks(); }],
  ['일정-새로고침', async (p) => { await p.go(GO); await p.tap('[data-ago="0"]'); const e = await p.ev(ends); await p.S('Page.reload'); await nap(800); await p.text('/돌아설 때까지/'); if (e !== await p.ev(ends)) throw new Error('시각이 바뀌었다'); await p.go(); await p.until(`!document.querySelector('#trip').hidden`, '돌아가기 줄이 없다'); }],
  ['잘못된-QR', async (p) => { await p.go('go/#r=none&s=x'); await p.text('/열 수 없어요|못 받았어요/'); await p.looks(); await p.shot('1'); }],
  ['자료-못-받음', async (p) => { await p.S('Network.setBlockedURLs', { urls: ['*/data/*', '*stations.json*'] }); await p.go(GO); await p.text('/못 받았어요|받지 못/'); await p.shot('1'); }],
];
const list = [...flows];
await Promise.all([0, 1, 2, 3].map(async () => { while (list.length) await phone(...list.shift()); }));
console.log(bad ? `${bad} 흐름에 문제` : `흐름 ${flows.length}개 모두 통과`);
c.kill();
process.exit(bad ? 1 : 0);
