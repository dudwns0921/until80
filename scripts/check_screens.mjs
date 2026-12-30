// 화면 폭마다 넘침, 단추 크기, 글자 크기와 대비, 콘솔 오류를 재고 그림을 남긴다. 실행: node scripts/check_screens.mjs [주소] [그림 폴더]
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
const base = process.argv[2] ?? 'http://localhost:4321/';
const out = process.argv[3] ?? 'docs/screens';
mkdirSync(out, { recursive: true });
const go = '#' + new URLSearchParams({ r: 'jeonju', s: 'CV003009', p: '차경-jeonju', m: '24', t: '10' });
const click = (s) => `document.querySelector(${JSON.stringify(s)}).click()`;
const dial = (n) => `{const d=document.querySelector('#dial');d.value=${n};d.dispatchEvent(new Event('input'))}`;
// 시작한 지 n분이 지난 것으로 만든다
const shift = (n) => `{const k='until80-go',t=JSON.parse(localStorage.getItem(k));t.session.startedAt-=${n}*6e4;t.session.endsAt-=${n}*6e4;localStorage.setItem(k,JSON.stringify(t));location.reload()}`;
// 서울숲역 앞에 있는 것으로 만든다
const GEO = 'GEO 37.5436 127.0446';
// 시간을 바꾸고 지도를 조금 끌어도 이름표끼리의 간격이 그대로인지 본다
const PINS = `window.at=()=>Object.fromEntries([...document.querySelectorAll('.pin')].map(e=>{const r=e.getBoundingClientRect();return [e.getAttribute('aria-label').split(',')[0],[r.left+r.width/2,r.top+r.height/2]]}));window.a0=at()`;
const SAME = `{const a=a0,b=at(),k=Object.keys(a),dx=b[k[0]][0]-a[k[0]][0],dy=b[k[0]][1]-a[k[0]][1];if(window.moved||(window.moved=1,Math.hypot(dx,dy)>=5));else throw new Error('지도가 안 움직였다 '+JSON.stringify([dx,dy,k[0],document.elementFromPoint(850,400)?.className]));for(const n of k)if(b[n]&&(Math.abs(b[n][0]-a[n][0]-dx)>2||Math.abs(b[n][1]-a[n][1]-dy)>2))throw new Error(n+' 이름표가 옮겨졌다')}`;
// 다른 화면에 갔다가 돌아와도 같은 자리다
const BACK = `{const b=at();for(const n in a0)if(!b[n])throw new Error(n+' 없음');const k=Object.keys(a0),dx=b[k[0]][0]-a0[k[0]][0],dy=b[k[0]][1]-a0[k[0]][1];for(const n of k)if(Math.abs(b[n][0]-a0[n][0]-dx)>2||Math.abs(b[n][1]-a0[n][1]-dy)>2)throw new Error(n+' 돌아오니 옮겨졌다')}`;
const snap = (s) => `if(document.querySelector('[data-snap]').dataset.snap!=='${s}')throw new Error('판이 ${s} 가 아니라 '+document.querySelector('[data-snap]').dataset.snap)`;
const rolled = (on) => `if((document.querySelector('#roll,#sheet').scrollTop>5)!==${on}||scrollY)throw new Error('판 안 구르기 '+document.querySelector('#roll,#sheet').scrollTop+' '+scrollY)`;
// 판과 겹친 이름표와 차 표시는 판 뒤에 있어야 한다
const UNDER = `{const s=document.querySelector('.side,.sheet'),t=s.getBoundingClientRect();let n=0;for(const e of document.querySelectorAll('.pin,.car')){const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;if(y<t.top+2||y>t.bottom||x<0||x>innerWidth)continue;n++;if(e.contains(document.elementFromPoint(x,y)))throw new Error(e.textContent+' 이름표가 판 위에 있다')}if(!n)throw new Error('판과 겹친 이름표가 없어 못 쟀다')}`;
const REC = '?r=seoul-seongdong&s=HE240091';
const all = [
  ['avn-list', '', 1280, 720, [`if(document.querySelector('#go').checkVisibility())throw new Error('충전소를 고르기 전인데 가져가기 단추가 있다')`]], ['home-list', '', 390, 844, []], ['home-list320', '', 320, 640, []], ['home-pick', '', 390, 844, [click('#chargers button'), `if(document.querySelector('#home').dataset.mode!=='rec')throw new Error('안 열렸다')`]], ['avn-pangyo', '?r=gg-bundang&s=ST411347', 1280, 720, []], ['home-pangyo', '?r=gg-bundang&s=ST411347', 390, 844, []], ['avn-ai', REC, 1280, 720, [click('[data-tally]')]], ['home-ai', REC, 390, 844, [click('[data-tally]')]], ['avn-still', REC, 1280, 720, [PINS, dial(47), dial(49), dial(48), 'DRAG 850 400 838 408', SAME, 'DRAG 1000 300 500 560', 'DRAG 500 560 1000 300', SAME, 'DRAG 1100 200 480 200', 'DRAG 480 200 1100 200', SAME, `window.a0=at()`, click('#other'), click('#chargers button'), `new Promise(r=>setTimeout(r,1500))`, BACK]], ['avn-back', REC, 1280, 720, [click('#other'), `new Promise(r=>setTimeout(r,1500))`]],
  ['avn-24', REC, 1280, 720, []], ['avn-low', REC, 1408, 620, []], ['avn-time', REC, 1280, 720, [click('#own')]], ['home-time', REC, 390, 844, [click('#own')]], ['home-time320', REC, 320, 640, [click('#own')]],
  ['home-typed', REC, 390, 844, [click('#own'), `document.querySelector('#timef input').value='25';document.querySelector('#timef .btn').click()`, `if(!(document.querySelector('#min').textContent==='25분'&&/직접 맞춘/.test(document.querySelector('#carline').textContent)&&/출발하기/.test(document.querySelector('#go').textContent)))throw new Error('25분이 안 들어갔다')`]],
  ['home-calc', REC, 390, 844, [click('#own'), `document.querySelector('#carf [name=now]').value='60';document.querySelector('#carf .sub').click()`, `if(!(/넣은 배터리 60%/.test(document.querySelector('#carline').textContent)&&parseInt(document.querySelector('#min').textContent)<48))throw new Error('배터리로 계산되지 않았다')`]],
  ['car-rec', REC, 1408, 620, [`if(!(document.querySelector('#walk').hidden&&/휴대폰으로/.test(document.querySelector('#go').textContent)))throw new Error('차 화면이 아니다')`]], ['car-narrow', REC, 800, 1000, [`if(!(document.querySelector('#walk').hidden&&/휴대폰으로/.test(document.querySelector('#go').textContent)))throw new Error('좁은 차 화면이 휴대폰처럼 나온다')`]],
  ['avn-low-list', '', 1408, 620, [`if(document.querySelector('#go').checkVisibility())throw new Error('충전소를 고르기 전인데 가져가기 단추가 있다')`]], ['avn-low-brand', REC, 1408, 620, [click('[data-cat=cafe]')]], ['home-old', '', 390, 844, [`localStorage.setItem('until80',JSON.stringify({last:{region:'jeonju',station:'CV003009'}}));location.reload()`, `if(!document.querySelector('#chargers').textContent.includes('성수'))throw new Error('옛 충전소가 열렸다')`]], ['avn-near', '', 1280, 720, [GEO, click('#near'), `new Promise((r,x)=>{const t=Date.now(),f=()=>/가까운 .*순서/.test(document.querySelector('#near-note').textContent)?r():Date.now()-t>9000?x(new Error('위치 목록이 안 떴다')):setTimeout(f,200);f()})`]], ['home-auto', '', 390, 844, [GEO, `location.reload()`, `if(!/가까운 .*순서/.test(document.querySelector('#near-note').textContent))throw new Error('첫 화면이 현위치가 아니다')`]], ['avn-auto', '', 1280, 720, [GEO, `location.reload()`, `if(!/가까운 .*순서/.test(document.querySelector('#near-note').textContent))throw new Error('첫 화면이 현위치가 아니다')`]], ['home-near', '', 390, 844, [GEO, click('#near'), `new Promise((r,x)=>{const t=Date.now(),f=()=>/가까운 .*순서/.test(document.querySelector('#near-note').textContent)?r():Date.now()-t>9000?x(new Error('위치 목록이 안 떴다')):setTimeout(f,200);f()})`]], ['avn-visit', REC, 1280, 720, [click('[data-cat=visit]')]], ['avn-34', REC, 1280, 720, [dial(34)]], ['avn-12', REC, 1280, 720, [dial(12)]], ['avn-meal', REC, 1280, 720, [dial(48), click('[data-cat=dining]')]], ['avn-fav', REC, 1280, 720, [click('#star')]],
  ...[['home-weekly', 390, 844], ['avn-weekly', 1280, 720], ['avn-low-weekly', 1408, 620]].map(([n, w, h]) => [n, '', w, h, [`localStorage.setItem('until80',JSON.stringify({favs:[{region:'gg-bundang',station:'EC410146',name:'율동공원',seenWeek:'2026-12-20'}]}));location.reload()`, `if(!document.querySelector('.weekly.fav+.chargers'))throw new Error('단골 소식이 목록 앞에 없다')`]]),
  ['home-weekly-pick', '', 390, 844, [`new Promise(r=>setTimeout(()=>{window.want=document.querySelector('#weekly b').textContent.split(' 외 ')[0];document.querySelector('#weekly button').click();setTimeout(r,1500)},1200))`, `if(document.querySelector('#home').dataset.mode!=='rec'||(!document.querySelector('#pick').textContent.includes(want)&&!/쉬세요/.test(document.querySelector('#pick').textContent)))throw new Error('새로 나온 곳이 안 열렸다 '+want+' / '+document.querySelector('#pick').textContent)`]],
  ['avn-qr', REC, 1280, 720, [click('#go')]], ['avn-set', REC, 1280, 720, [click('#where')]], ['avn-1920', REC, 1920, 1080, []],
  ['home-390', REC, 390, 844, []], ['home-320', REC, 320, 640, []], ['home-430', REC, 430, 932, []], ['home-set', REC, 390, 844, [click('#where')]],
  ['home-full', REC, 390, 844, ['SWIPE 195 640 250', snap('full'), UNDER]], ['home-peek', REC, 390, 844, ['SWIPE 195 560 790', snap('peek')]], ['home-pull', '', 390, 500, ['SWIPE 195 400 100', snap('full'), 'SWIPE 195 440 300', rolled(true), 'SWIPE 195 200 480', 'SWIPE 195 150 330', snap('half'), rolled(false)]], ['go-pull', 'go/' + go, 390, 700, [click('[data-ago]'), 'SWIPE 195 500 150', snap('full'), UNDER, 'SWIPE 195 560 760', 'SWIPE 195 200 420', snap('half')]],
  ['go-ask', 'go/' + go, 390, 844, []], ['go-run', 'go/' + go, 390, 844, [click('[data-ago]')]], ['go-run-320', 'go/' + go, 320, 640, [click('[data-ago]')]],
  ['go-turn', 'go/' + go, 390, 844, [click('[data-ago]'), shift(15.5)]], ['go-late', 'go/' + go, 390, 844, [click('[data-ago]'), shift(20)]], ['go-done', 'go/' + go, 390, 844, [click('[data-ago]'), shift(25)]], ['go-none', 'go/', 390, 844, []],
];
const only = process.env.ONLY?.split(',');
const jobs = all.filter((j) => !only || only.some((o) => j[0].startsWith(o)));
const measure = `(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }); };
  const lum = (c) => { const v = c.map((x) => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const rgb = (s) => { const m = s.match(/[\\d.]+/g).map(Number); return m.length < 4 ? [...m, 1] : m; };
  const bg = (e) => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c[3] > .95) return c; } return [11, 12, 13]; };
  const min = innerWidth > 900 ? 76 : 44, bad = { small: [], tiny: [], low: [] }, top = document.querySelector('dialog[open]');
  const area = top ?? document.body;
  for (const b of area.querySelectorAll('button,a.btn,a.sub,select,input:not([type=range])')) { const r = b.getBoundingClientRect(); if (vis(b) && !b.closest('.pin,.gl') && r.height < (b.closest('dialog') ? 44 : min) - .5 && !b.classList.contains('undo')) bad.small.push((b.textContent || b.name).trim().slice(0, 20) + ' ' + Math.round(r.height)); }
  const w = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const e = w.currentNode.parentElement; if (!w.currentNode.data.trim() || !vis(e) || e.closest('.maplibregl-ctrl,script,style,.dot')) continue; const s = getComputedStyle(e), f = parseFloat(s.fontSize); if (f < 14) bad.tiny.push(e.textContent.slice(0, 20) + ' ' + f); const a = lum(rgb(s.color)), b = lum(bg(e)), k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); if (k < 4.5) bad.low.push(e.textContent.trim().slice(0, 20) + ' ' + k.toFixed(2)); }
  const side = document.querySelector('.side'), over = innerWidth > 900 && side ? Math.max(0, side.scrollHeight - side.clientHeight) : 0;
  const over2 = [...area.querySelectorAll('.pin:not(.dot),.cats,.near,.other,.own,.hand,.dock')].filter(vis).map((e) => [e, e.getBoundingClientRect()]).filter(([e, r]) => innerWidth > 900 || !e.matches('.pin') || r.top + r.height / 2 < side?.getBoundingClientRect().top), hit = [];
  if (!top) over2.forEach(([a, r], i) => over2.slice(i + 1).forEach(([b, s]) => { if (r.left < s.right - 1 && s.left < r.right - 1 && r.top < s.bottom - 1 && s.top < r.bottom - 1) hit.push(a.textContent.trim().slice(0, 14) + ' x ' + b.textContent.trim().slice(0, 14)); }));
  return { hit, overX: document.documentElement.scrollWidth - innerWidth, overY: innerWidth <= 900 ? Math.max(0, document.scrollingElement.scrollHeight - innerHeight) : 0, panelOver: over, map: !!document.querySelector('canvas'), ...bad };
})()`;
const c = spawn(process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + mkdtempSync(tmpdir() + '/u80-'), '--enable-unsafe-swiftshader', 'about:blank']);
const url = await new Promise((r) => { let b = ''; c.stderr.on('data', (d) => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) r(m[0]); }); });
const ws = new WebSocket(url);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const wait = new Map();
const errs = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') errs.get(m.sessionId)?.push(m.params.exceptionDetails.exception?.description?.slice(0, 200) ?? m.params.exceptionDetails.text); wait.get(m.id)?.(m.result ?? m.error); wait.delete(m.id); };
const S = (method, params = {}, sessionId) => new Promise((r) => { const k = ++id; wait.set(k, r); setTimeout(() => { if (wait.has(k) && method.startsWith('Input')) { errs.get(sessionId)?.push(method + ' ' + params.type + ' 답 없음'); r(); } }, 4000).unref(); ws.send(JSON.stringify({ id, method, params, sessionId })); });
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
async function run([name, path, width, height, acts]) {
  const { browserContextId } = await S('Target.createBrowserContext');
  const { targetId } = await S('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId: x } = await S('Target.attachToTarget', { targetId, flatten: true });
  errs.set(x, []);
  await S('Runtime.enable', {}, x);
  await S('Page.enable', {}, x);
  await S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: width < 901 ? 2 : 1, mobile: width < 901 }, x);
  if (name.startsWith('car-')) await S('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 15) Chrome/147 until80-aaos' }, x);
  await S('Page.navigate', { url: base + path }, x);
  await nap(4500);
  for (const a of acts) {
    if (a.startsWith('DRAG ')) { const [, x0, y0, x1, y1] = a.split(' ').map(Number), M = (type, x_, y_) => S('Input.dispatchMouseEvent', { type, x: x_, y: y_, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 }, x); await M('mousePressed', x0, y0); for (let i = 1; i <= 6; i++) { await M('mouseMoved', x0 + (x1 - x0) * i / 6, y0 + (y1 - y0) * i / 6); await nap(40); } await nap(300); await M('mouseReleased', x1, y1); await nap(900); continue; }
    if (a.startsWith('SWIPE ')) { await S('Page.bringToFront', {}, x); const [, x0, y0, y1] = a.split(' ').map(Number), T = (type, y) => S('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x0, y }] }, x); await T('touchStart', y0); for (let i = 1; i <= 10; i++) { await T('touchMove', y0 + (y1 - y0) * i / 10); await nap(20); } await nap(120); await T('touchEnd', y1); await nap(700); continue; }
    if (a.startsWith('GEO ')) { const [, latitude, longitude] = a.split(' ').map(Number); await S('Browser.grantPermissions', { permissions: ['geolocation'], browserContextId }); await S('Emulation.setGeolocationOverride', { latitude, longitude, accuracy: 10 }, x); continue; }
    const r = await S('Runtime.evaluate', { expression: a, awaitPromise: true }, x); if (r.exceptionDetails) errs.get(x).push('ACT ' + r.exceptionDetails.exception?.description?.slice(0, 160)); await nap(a.includes('reload') ? 4500 : 1400); }
  const v = (await S('Runtime.evaluate', { returnByValue: true, expression: measure }, x)).result?.value;
  const bad = !v || v.overX > 0 || v.overY > 0 || v.hit.length || v.panelOver > 0 || v.small.length || v.tiny.length || v.low.length || errs.get(x).length;
  if (bad) failed++;
  console.log(bad ? 'NG' : 'ok', name, `${width}x${height}`, JSON.stringify(bad ? { ...v, errs: errs.get(x) } : { map: v.map }));
  const shot = await S('Page.captureScreenshot', { format: 'png' }, x);
  writeFileSync(`${out}/${name}.png`, Buffer.from(shot.data, 'base64'));
  await S('Target.disposeBrowserContext', { browserContextId });
}
// 네 개씩 함께 돌린다
// 위치와 끌기는 크롬이 맨 앞의 탭에만 주므로 나중에 하나씩 돌린다
// 지도가 옮겨 가는 움직임도 뒤에 있는 탭에서는 멈추므로 avn-back 도 혼자 돌린다
const solo = (j) => j[0] === 'avn-back' || j[4].some((a) => a === GEO || String(a).startsWith('SWIPE ') || String(a).startsWith('DRAG '));
const geo = jobs.filter((j) => solo(j)), rest = jobs.filter((j) => !solo(j));
await Promise.all([0, 1, 2, 3].map(async () => { while (rest.length) await run(rest.shift()); }));
for (const j of geo) await run(j);
console.log(failed ? `${failed} 화면에 문제` : '모든 화면 통과');
c.kill();
process.exit(failed ? 1 : 0);
