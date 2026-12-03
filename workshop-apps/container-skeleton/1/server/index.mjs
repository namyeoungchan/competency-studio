// moco 컨테이너 앱 기본 틀 (Node 22, 외부 패키지 없음)
// - 정적 화면(public/)과 앱 API(/api/*)를 제공한다. 프롬프트는 서버(server/prompts)에만 있고 브라우저로 내려가지 않는다.
// - AI 호출·저장은 모두 플랫폼 게이트웨이(MOCO_GATEWAY_URL)를 거친다. 마스킹·예산·참가자별 과금은 게이트웨이가 한다.
// - 이 컨테이너는 Anthropic 키, Render 키, DB 접속 정보를 받지 않는다. docs/operations/container-apps.md
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createPublicKey, verify } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from './template.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, '..', 'public');
const env = name => { const v = process.env[name]; if (!v) throw new Error(`${name} 환경 변수가 없음`); return v; };
const PORT = Number(process.env.PORT || 8080);
const WORKSHOP_ID = env('WORKSHOP_ID'), APP_ID = env('APP_ID');
const GATEWAY = env('MOCO_GATEWAY_URL').replace(/\/$/, ''), APP_TOKEN = env('MOCO_GATEWAY_TOKEN');
const SESSION_KEY = createPublicKey(env('MOCO_SESSION_PUBLIC_KEY'));
const SECURE_COOKIE = process.env.NODE_ENV === 'production';
const MAX_BODY = 64 * 1024;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };
const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store',
};

function send(res, status, body, type = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(status, { ...HEADERS, 'Content-Type': type, ...extra });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
async function readJson(req) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > MAX_BODY) throw Object.assign(new Error('too large'), { status: 413, code: 'prompt_too_large' }); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { throw Object.assign(new Error('bad json'), { status: 400, code: 'invalid_vars' }); }
}

/* 참가자 세션: 게이트웨이가 Ed25519로 서명한 토큰. 이 컨테이너는 검증만 하고 발급하지 않는다. */
function session(req) {
  const m = /(?:^|;\s*)moco_session=([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)/.exec(req.headers.cookie || '');
  if (!m) return null;
  const [body, sig] = m[1].split('.');
  if (!verify(null, Buffer.from(body), SESSION_KEY, Buffer.from(sig, 'base64url'))) return null;
  const claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  if (claims.ws !== WORKSHOP_ID || claims.app !== APP_ID || !(claims.exp * 1000 > Date.now())) return null;
  return { token: m[1], code: claims.code, day: claims.day };
}
async function gateway(pathname, { method = 'POST', body, sessionToken } = {}) {
  const r = await fetch(GATEWAY + pathname, {
    method, body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'content-type': 'application/json', authorization: `Bearer ${APP_TOKEN}`, ...(sessionToken ? { 'x-moco-session': sessionToken } : {}) },
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.message || r.statusText), { status: r.status === 401 ? 401 : r.status >= 500 ? 502 : r.status, code: data.code || 'server' });
  return data;
}

/* 입력 검증은 서버에서 한다. 브라우저가 보낸 값은 믿지 않는다. */
const str = (v, max) => { if (typeof v !== 'string' || v.length > max) throw Object.assign(new Error('invalid'), { status: 400, code: 'invalid_vars' }); return v; };
const ROUTES = {
  'POST /api/session': async (req, res) => {
    const { code } = await readJson(req);
    const s = await gateway('/v1/sessions', { body: { code: str(code, 20) } });
    send(res, 200, { participant: s.participant }, undefined, {
      'Set-Cookie': `moco_session=${s.token}; Path=/; HttpOnly; SameSite=Strict${SECURE_COOKIE ? '; Secure' : ''}; Max-Age=${12 * 3600}`,
    });
  },
  'POST /api/ideas': async (req, res, s) => {
    const b = await readJson(req);
    const existing = Array.isArray(b.existing) ? b.existing.slice(0, 50).map(x => ({ text: str(x?.text ?? '', 200) })) : [];
    const prompt = await render('ideas', { topic: str(b.topic, 300), more: !!b.more, existing });
    const r = await gateway('/v1/ai/messages', { sessionToken: s.token, body: {
      messages: [{ role: 'user', content: prompt }], maxTokens: 1500, format: 'json',
      schema: { type: 'object', required: ['items'], properties: { items: { type: 'array', minItems: 3, maxItems: 5, items: { type: 'object', required: ['text'], properties: { text: { type: 'string', maxLength: 200 } } } } } },
      label: 'ideas',
    } });
    send(res, 200, { items: r.json.items });
  },
  'GET /api/project': async (req, res, s) => send(res, 200, (await gateway('/v1/data/projects/main', { method: 'GET', sessionToken: s.token })).doc || null),
  'PUT /api/project': async (req, res, s) => { const doc = await readJson(req); await gateway('/v1/data/projects/main', { method: 'PUT', body: { doc }, sessionToken: s.token }); send(res, 200, { ok: true }); },
};

async function serveStatic(res, urlPath) {
  const rel = decodeURIComponent(urlPath === '/' ? '/index.html' : urlPath);
  const file = path.resolve(PUBLIC, '.' + rel);
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
  try { send(res, 200, await readFile(file), TYPES[path.extname(file)] || 'application/octet-stream'); }
  catch { send(res, 404, 'Not found', 'text/plain; charset=utf-8'); }
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (req.method === 'GET' && url.pathname === '/healthz') return send(res, 200, { ok: true, release: process.env.MOCO_RELEASE || 'dev' });
    const key = `${req.method} ${url.pathname}`;
    if (ROUTES[key]) {
      const s = key === 'POST /api/session' ? null : session(req);
      if (key !== 'POST /api/session' && !s) return send(res, 401, { code: 'session_expired', message: '참가 코드를 다시 입력해 주세요' });
      return await ROUTES[key](req, res, s);
    }
    if (url.pathname.startsWith('/api/')) return send(res, 404, { code: 'not_found' });
    if (req.method === 'GET') return await serveStatic(res, url.pathname);
    send(res, 405, { code: 'method_not_allowed' });
  } catch (e) {
    console.error('[app]', e.code || '', e.message);
    send(res, e.status || 500, { code: e.code || 'server', message: e.status && e.status < 500 ? e.message : '일시적인 오류입니다' });
  }
});
if (process.argv[1] === fileURLToPath(import.meta.url)) server.listen(PORT, () => console.log(`listening on ${PORT}`));
