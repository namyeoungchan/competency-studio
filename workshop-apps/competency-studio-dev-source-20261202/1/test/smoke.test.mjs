// 가짜 게이트웨이로 앱 서버를 띄워 확인한다: npm ci && node --test test/
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { generateKeyPairSync, sign } from 'node:crypto';

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const seen = [];
const token = claims => { const body = Buffer.from(JSON.stringify(claims)).toString('base64url'); return `${body}.${sign(null, Buffer.from(body), privateKey).toString('base64url')}`; };
let gw, app, base;

before(async () => {
  gw = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks)) : null;
    const json = (s, d) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(d)); };
    if (req.headers.authorization !== 'Bearer app-token') return json(401, { code: 'forbidden' });
    if (req.url === '/v1/sessions') return body.code === 'ABCD-2345'
      ? json(200, { token: token({ ws: 'ws-test', app: 'competency-studio-dev-source-20261202', code: 'ABCD-2345', day: 1, exp: Date.now() / 1000 + 3600 }), participant: { code: 'ABCD-2345', day: 1 } })
      : json(401, { code: 'invalid_code' });
    if (!req.headers['x-moco-session']) return json(401, { code: 'session_expired' });
    if (req.url === '/v1/ai/messages') { seen.push(body); return json(200, { json: { perfs: [{ title: '매출 목표를 달성함', detail: '매출액', basis: '영업' }] }, usage: {} }); }
    json(404, { code: 'not_found' });
  }).listen(0);
  Object.assign(process.env, {
    WORKSHOP_ID: 'ws-test', APP_ID: 'competency-studio-dev-source-20261202', MOCO_GATEWAY_URL: `http://127.0.0.1:${gw.address().port}`,
    MOCO_GATEWAY_TOKEN: 'app-token', MOCO_SESSION_PUBLIC_KEY: publicKey.export({ type: 'spki', format: 'pem' }),
  });
  ({ server: app } = await import('../server/index.mjs'));
  await new Promise(r => app.listen(0, r));
  base = `http://127.0.0.1:${app.address().port}`;
});
after(() => { app.close(); gw.close(); });

const call = (method, path, body, cookie) => fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
const project = { id: 'pj1', job: '영업 관리자', org: '', jobDesc: '거래처를 관리함', perfs: [{ id: 'pf1', title: '', detail: '' }], comps: [], sourceIds: [] };

test('화면에는 프롬프트·고객 자료·외부 CDN이 없음', async () => {
  const r = await call('GET', '/');
  assert.equal(r.status, 200);
  const html = await r.text();
  for (const s of ['<과제>', '출력 형식', '컨설턴트를 돕는 어시스턴트', '문체 규칙', 'pool-data', 'cdnjs', 'fonts.googleapis']) assert.ok(!html.includes(s), s);
  assert.match(r.headers.get('content-security-policy'), /connect-src 'self'/);
});

test('참가 코드 없이 AI를 부르면 401, 틀린 코드는 거부', async () => {
  assert.equal((await call('POST', '/api/ai', { fn: 'fillPerfs', args: [], callIndex: 0, p: project })).status, 401);
  assert.equal((await call('POST', '/api/session', { code: 'ZZZZ-ZZZZ' })).status, 401);
});

test('입장 → AI 요청: 프롬프트는 서버에서 만들어 게이트웨이로', async () => {
  const s = await call('POST', '/api/session', { code: 'ABCD-2345' });
  assert.equal(s.status, 200);
  const cookie = s.headers.get('set-cookie').split(';')[0];
  assert.equal((await call('GET', '/api/me', undefined, cookie)).status, 200);
  const r = await call('POST', '/api/ai', { fn: 'fillPerfs', args: [], callIndex: 0, p: project }, cookie);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).result.perfs[0].title, '매출 목표를 달성함');
  const sent = seen.at(-1);
  assert.equal(sent.label, 'fillPerfs');
  assert.equal(sent.format, 'json');
  assert.match(sent.messages[0].content, /직무명: 영업 관리자/);
  assert.match(sent.messages[0].content, /문체 규칙/);
  assert.equal((await call('POST', '/api/ai', { fn: 'eval', args: [], callIndex: 0, p: project }, cookie)).status, 400);
});

test('브라우저 라이브러리는 이미지 안에서 제공, 그 밖의 경로는 404', async () => {
  assert.equal((await call('GET', '/vendor/xlsx.full.min.js')).status, 200);
  for (const p of ['/vendor/../package.json', '/server/studio-prompts.mjs', '/%2e%2e/server/index.mjs']) assert.equal((await call('GET', p)).status, 404, p);
});
