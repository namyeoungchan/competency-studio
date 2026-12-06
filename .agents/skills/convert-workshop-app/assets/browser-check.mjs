// 변환한 앱을 헤드리스 Chrome으로 열어 입장 → (선택) 버튼 몇 개 누르기 → 화면·콘솔 오류를 확인한다.
// dev-gateway.mjs로 앱을 먼저 띄운다. 사용:
//   node browser-check.mjs <출력 폴더> [누를 버튼 문구 ...]
// 예: node browser-check.mjs .app-intake/j123/shots "새 프로젝트" "핵심 성과" "성과 예시 채우기"
// Chrome 경로가 다르면 CHROME 환경 변수로 지정한다.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [out, ...clicks] = process.argv.slice(2);
if (!out) { console.error('사용: node browser-check.mjs <출력 폴더> [버튼 문구 ...]'); process.exit(1); }
mkdirSync(out, { recursive: true });
const CHROME = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
if (!CHROME) { console.error('Chrome을 찾지 못함 (CHROME 환경 변수로 지정)'); process.exit(1); }
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9336', '--no-first-run', '--hide-scrollbars', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'cdp-'))}`, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let target; for (let i = 0; i < 40 && !target; i++) { await sleep(250); try { target = (await (await fetch('http://127.0.0.1:9336/json')).json()).find(t => t.type === 'page'); } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
let id = 0; const pending = new Map(); const problems = [];
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') problems.push('예외: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push('console.error: ' + m.params.args.map(a => a.value ?? a.description).join(' '));
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/status of 40[14]/.test(m.params.entry.text)) problems.push('로그: ' + m.params.entry.text);
});
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async expr => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true })).result?.result?.value;
const shot = async name => { await sleep(900); const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(out, name + '.png'), Buffer.from(r.result.data, 'base64')); console.log('화면', path.join(out, name + '.png')); };
await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'http://127.0.0.1:5288/' }); await sleep(1800);
await shot('1-start');
const gate = await js(`(()=>{const byLabel=[...document.querySelectorAll('label')].find(l=>l.textContent.includes('참가 코드')); const i=document.querySelector('input[aria-label="참가 코드"], #moco-code') || (byLabel && (byLabel.control || byLabel.querySelector('input'))); if(!i) return false; i.value='TEST-0001'; i.closest('form').requestSubmit(); return true})()`);
console.log(gate ? '참가 코드 입력' : '참가 코드 화면 없음');
await sleep(1800); await shot('2-entered');
for (const [n, text] of clicks.entries()) {
  const ok = await js(`(()=>{const el=[...document.querySelectorAll('button,a,[role=button],[data-act]')].find(e=>e.textContent.trim().includes(${JSON.stringify(text)})); if(!el) return false; el.click(); return true})()`);
  console.log(ok ? `누름: ${text}` : `못 찾음: ${text}`);
  await sleep(2000); await shot(`${n + 3}-${text.replace(/[^\p{L}\p{N}]+/gu, '-')}`);
}
console.log(problems.length ? '문제:\n' + problems.map(x => '  ' + x).join('\n') : '콘솔 오류·CSP 위반 없음');
ws.close(); chrome.kill();
process.exit(problems.length ? 1 : 0);
