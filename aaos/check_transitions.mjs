// 차량 에뮬레이터에서 화면 전환을 확인한다. 쓰는 법: node aaos/check_transitions.mjs emulator-5554 [그림 폴더]
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const [serial, out = '/tmp/carshots'] = process.argv.slice(2);
const APP = 'com.elioground.until80';
const adb = (...a) => execFileSync(`${process.env.HOME}/Library/Android/sdk/platform-tools/adb`, ['-s', serial, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sh = (...a) => adb('shell', ...a);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const PROP = { EV_BATTERY_LEVEL: ['0x11600309', '-f'], EV_CHARGE_STATE: ['0x11400F41', '-i'], EV_CHARGE_TIME_REMAINING: ['0x11400F43', '-i'] };
// 가상 차의 값을 바꾼다. 에뮬레이터에서 adb root 가 되어 있어야 한다.
const inject = (name, v) => sh('dumpsys', 'android.hardware.automotive.vehicle.IVehicle/default', '--set', PROP[name][0], '-a', '0', PROP[name][1], PROP[name][1] === '-f' ? Number(v).toFixed(1) : String(v));
const user = sh('am', 'get-current-user');
const start = () => sh('am', 'start', '--user', user, '-n', `${APP}/.MainActivity`);
const top = () => sh('dumpsys', 'activity', 'activities').split('\n').find((l) => /topResumedActivity|ResumedActivity:/.test(l))?.trim() ?? '';
const display = (sh('dumpsys', 'SurfaceFlinger', '--display-id').match(/Display (\d+)/) ?? [])[1];
const shot = (n) => writeFileSync(`${out}/${n}.png`, execFileSync(`${process.env.HOME}/Library/Android/sdk/platform-tools/adb`, ['-s', serial, 'exec-out', 'screencap', '-d', display, '-p'], { maxBuffer: 5e7, stdio: ['ignore', 'pipe', 'ignore'] }));
let bad = 0;
const ok = (n, c, d = '') => { if (!c) bad++; console.log(c ? 'ok' : 'NO', n, d); };

async function pages() {
  const pid = sh('pidof', APP);
  adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
  return (await fetch('http://127.0.0.1:9333/json')).json();
}
async function run(js) {
  const t = (await pages()).find((p) => p.type === 'page' && !p.url.includes('genrank.com') && /localhost:4321|until80/.test(p.url));
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r, x) => { ws.onopen = r; ws.onerror = x; });
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: js, returnByValue: true, awaitPromise: true, userGesture: true } }));
  const v = await new Promise((r) => { ws.onmessage = (e) => r(JSON.parse(e.data)); });
  ws.close();
  if (v.result?.exceptionDetails) throw new Error(JSON.stringify(v.result.exceptionDetails).slice(0, 400));
  return v.result.result.value;
}
const now = () => run(`({size:innerWidth+'x'+innerHeight,mode:document.querySelector('.home').dataset.mode,stn:stn.textContent,car:carline.textContent,min:document.getElementById('min').innerText,pick:document.querySelector('#pick h1').innerText})`);

sh('cmd', 'car_service', 'emulate-driving-state', 'park');
adb('root'); adb('wait-for-device'); adb('reverse', 'tcp:4321', 'tcp:4321');
// 가상 차의 배터리는 150kWh. 51kWh 면 34%
inject('EV_BATTERY_LEVEL', 51000); inject('EV_CHARGE_STATE', 3); inject('EV_CHARGE_TIME_REMAINING', 0);
sh('am', 'force-stop', '--user', user, APP); start(); await wait(5000);
ok('시작: 충전소 고르기', (await now()).mode === 'near', JSON.stringify(await now())); shot('1-near');
sh('cmd', 'location', 'set-location-enabled', 'true', '--user', user); adb('emu', 'geo', 'fix', '127.0559', '37.5446');
await run(`document.getElementById('near').click()`);
for (let i = 0; i < 9; i++) { await wait(1000); adb('emu', 'geo', 'fix', '127.0559', '37.5446'); if (/가까운 .*순서/.test(await run(`document.getElementById('near-note').textContent`))) break; }
ok('현위치', /가까운 .*순서/.test(await run(`document.getElementById('near-note').textContent`)), await run(`document.querySelector('#chargers').innerText.split('\\n')[0]`));
ok('차 안인 것을 안다', await run(`document.documentElement.classList.contains('in-car')`));
await run(`document.querySelector('#chargers button, #chargers a').click()`); await wait(3500);
const a = await now(); ok('충전 전: 내 차 배터리', /내 차 34%에서 80%/.test(a.car), JSON.stringify(a)); shot('2-before');

inject('EV_CHARGE_STATE', 1); inject('EV_CHARGE_TIME_REMAINING', 41 * 60 + 30); await wait(1500);
const b = await now(); ok('충전 중: 차가 알려 준 시간', b.min.startsWith('41') && /차가 알려 준/.test(b.car), JSON.stringify(b)); shot('3-charging');

await run(`[...document.querySelectorAll('#say .src a')].at(-1).click()`); await wait(150); shot('4-loading'); await wait(6000); shot('4-answer');
const raw = (await pages()).find((p) => p.url.includes('genrank.com'));
ok('답변 원문이 차 안에서 열림', !!raw, raw ? `${raw.title} ${decodeURI(raw.url)}` : '');
sh('input', 'keyevent', 'BACK'); await wait(1500);
const c = await now(); ok('뒤로: 보던 화면 그대로', c.pick === b.pick && c.min === b.min && !(await pages()).some((p) => p.url.includes('genrank.com')), JSON.stringify(c));

await run(`document.getElementById('go').click()`); await wait(1200); shot('5-qr');
ok('QR', await run(`document.getElementById('d-qr').open`)); await run(`document.getElementById('d-qr').close()`);

sh('cmd', 'car_service', 'emulate-driving-state', 'drive'); await wait(3500); shot('6-drive');
ok('주행: 화면이 가려짐', !top().includes(`${APP}/.MainActivity`), top());
sh('cmd', 'car_service', 'emulate-driving-state', 'park'); await wait(3500); shot('7-parked');
const d = await now(); ok('다시 주차: 보던 화면 그대로', top().includes(APP) && d.pick === b.pick && d.stn === b.stn, `${top()} ${JSON.stringify(d)}`);

inject('EV_CHARGE_STATE', 2); await wait(1200); const e = await now(); ok('충전 끝', /끝났어요/.test(e.pick), JSON.stringify(e)); shot('8-done');
console.log(bad ? `실패 ${bad}` : '모든 전환 통과'); process.exit(bad ? 1 : 0);
