// 변환한 컨테이너 앱을 로컬에서 확인할 때 쓰는 가짜 게이트웨이.
// 사용: node dev-gateway.mjs <앱 폴더>/server/index.mjs [응답.json]
//   - 참가 코드 TEST-0001 로 입장, 앱은 http://127.0.0.1:5288
//   - /v1/ai/messages는 응답.json(없으면 {"ok":true})을 json으로 돌려주고, 받은 label·프롬프트 길이를 출력한다
//   - /v1/data는 메모리에 저장한다. 실제 마스킹·과금은 하지 않는다
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { generateKeyPairSync, sign } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const [, , entry, answerFile] = process.argv;
if (!entry) { console.error('사용: node dev-gateway.mjs <앱>/server/index.mjs [응답.json]'); process.exit(1); }
const answer = answerFile ? JSON.parse(readFileSync(answerFile, 'utf8')) : { ok: true };
const manifest = JSON.parse(readFileSync(path.join(path.dirname(entry), '..', 'moco.json'), 'utf8'));
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const token = c => { const b = Buffer.from(JSON.stringify(c)).toString('base64url'); return `${b}.${sign(null, Buffer.from(b), privateKey).toString('base64url')}`; };
const data = new Map();
http.createServer(async (req, res) => {
  const ch = []; for await (const c of req) ch.push(c);
  const body = ch.length ? JSON.parse(Buffer.concat(ch)) : null;
  const json = (s, d) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(d)); };
  if (req.headers.authorization !== 'Bearer dev-token') return json(401, { code: 'forbidden' });
  if (req.url === '/v1/sessions') {
    const code = String(body?.code || '').toUpperCase().replace(/\s/g, '').replace(/^(\w{4})(\w{4})$/, '$1-$2');
    return code === 'TEST-0001'
      ? json(200, { token: token({ ws: 'ws-dev', app: manifest.id, code, day: 1, exp: Date.now() / 1000 + 12 * 3600 }), participant: { code, day: 1 } })
      : json(401, { code: 'invalid_code', message: '참가 코드가 맞지 않음' });
  }
  if (!req.headers['x-moco-session']) return json(401, { code: 'session_expired' });
  if (req.url === '/v1/ai/messages') {
    const chars = (body.system || '').length + body.messages.reduce((a, m) => a + m.content.length, 0);
    console.log(`[gateway] ai label=${body.label} format=${body.format || 'text'} ${chars}자`);
    return json(200, { text: JSON.stringify(answer), json: body.format === 'json' ? answer : null, usage: { inputTokens: Math.ceil(chars / 2), outputTokens: 100, costKrw: 0 }, masked: {} });
  }
  const m = /^\/v1\/data\/([\w-]+)(?:\/([\w-]+))?$/.exec(req.url);
  if (m) {
    const k = `${m[1]}/${m[2]}`;
    if (req.method === 'PUT') { data.set(k, body.doc); return json(200, { ok: true, masked: {} }); }
    if (req.method === 'DELETE') { data.delete(k); return json(200, { ok: true }); }
    if (m[2]) return json(200, { doc: data.get(k) ?? null });
    return json(200, { items: [...data].filter(([x]) => x.startsWith(m[1] + '/')).map(([x, doc]) => ({ id: x.split('/')[1], doc })) });
  }
  json(404, { code: 'not_found' });
}).listen(5289, '127.0.0.1');
Object.assign(process.env, {
  PORT: '5288', WORKSHOP_ID: 'ws-dev', APP_ID: manifest.id, MOCO_GATEWAY_URL: 'http://127.0.0.1:5289', MOCO_GATEWAY_TOKEN: 'dev-token',
  MOCO_SESSION_PUBLIC_KEY: publicKey.export({ type: 'spki', format: 'pem' }), MOCO_RELEASE: `${manifest.id}-${manifest.version}-dev`,
});
const mod = await import(pathToFileURL(path.resolve(entry)).href);
if (mod.server && !mod.server.listening) mod.server.listen(5288, '127.0.0.1');
console.log(`앱 http://127.0.0.1:5288 · 참가 코드 TEST-0001 · 가짜 게이트웨이 127.0.0.1:5289`);
