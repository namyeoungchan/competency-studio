// PSI 역량 스튜디오 — moco 컨테이너 앱 (Node 22, 외부 패키지는 브라우저 라이브러리만)
// - 참가 코드 세션은 게이트웨이가 발급·서명하고, 이 서버는 검증만 한다.
// - 프롬프트는 서버(studio-prompts.mjs)에서만 만든다. 브라우저는 기능 이름·호출 번호·데이터만 보낸다.
// - AI 호출은 게이트웨이(MOCO_GATEWAY_URL)로만 한다. 마스킹·참가자별 과금·예산은 게이트웨이가 맡는다.
// - 고객 자료(역량 Pool·내장 사전)는 이 앱에 없다.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createPublicKey, verify } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRuntime } from './studio-prompts.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, '..', 'public');
const MODULES = path.join(ROOT, '..', 'node_modules');
const env = name => { const v = process.env[name]; if (!v) throw new Error(`${name} 환경 변수가 없음`); return v; };
const PORT = Number(process.env.PORT || 8080);
const WORKSHOP_ID = env('WORKSHOP_ID'), APP_ID = env('APP_ID');
const GATEWAY = env('MOCO_GATEWAY_URL').replace(/\/$/, ''), APP_TOKEN = env('MOCO_GATEWAY_TOKEN');
const SESSION_KEY = createPublicKey(env('MOCO_SESSION_PUBLIC_KEY'));
const SECURE_COOKIE = process.env.NODE_ENV === 'production';
const MAX_JSON = 64 * 1024, MAX_AI = 8 * 1024 * 1024;
const FUNCTIONS = new Set(createRuntime().names);
const VENDOR = {
  'xlsx.full.min.js': 'xlsx/dist/xlsx.full.min.js',
  'jszip.min.js': 'jszip/dist/jszip.min.js',
  'mammoth.browser.min.js': 'mammoth/mammoth.browser.min.js',
  'pdf.min.js': 'pdfjs-dist/build/pdf.min.js',
  'pdf.worker.min.js': 'pdfjs-dist/build/pdf.worker.min.js',
  'xlsx.bundle.js': 'xlsx-js-style/dist/xlsx.bundle.js',
};
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
// 원본이 한 파일 안의 인라인 스크립트·스타일로 되어 있어 'unsafe-inline'을 허용한다. 네트워크는 같은 출처로만.
const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
    + "font-src 'self' data:; worker-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
};
const JSON_RULE = '\n\n반드시 JSON 객체 하나만 출력하세요. 앞뒤 설명이나 코드블록 없이 JSON만 출력합니다.';

function send(res, status, body, type = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(status, { ...HEADERS, 'Cache-Control': 'no-store', 'Content-Type': type, ...extra });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
async function readJson(req, limit) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > limit) throw Object.assign(new Error('too large'), { status: 413, code: 'prompt_too_large' }); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { throw Object.assign(new Error('bad json'), { status: 400, code: 'invalid_vars' }); }
}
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

/* 브라우저가 보낸 값은 믿지 않는다: 기능 이름은 허용 목록, 데이터는 크기·형태만 확인하고 프롬프트 안에서는 데이터로만 쓰인다 */
function aiRequest(b) {
  const bad = msg => Object.assign(new Error(msg), { status: 400, code: 'invalid_vars' });
  if (!FUNCTIONS.has(b.fn)) throw bad('알 수 없는 기능');
  if (!Array.isArray(b.args) || b.args.length > 4) throw bad('args');
  if (!Number.isInteger(b.callIndex) || b.callIndex < 0 || b.callIndex > 50) throw bad('callIndex');
  if (!b.p || typeof b.p !== 'object' || !Array.isArray(b.p.perfs) || !Array.isArray(b.p.comps)) throw bad('project');
  for (const k of ['sources', 'materials']) if (b[k] !== undefined && !Array.isArray(b[k])) throw bad(k);
  return b;
}

const ROUTES = {
  'POST /api/session': async (req, res) => {
    const { code } = await readJson(req, MAX_JSON);
    if (typeof code !== 'string' || code.length > 20) return send(res, 400, { code: 'invalid_code' });
    const s = await gateway('/v1/sessions', { body: { code } });
    send(res, 200, { participant: s.participant }, undefined, {
      'Set-Cookie': `moco_session=${s.token}; Path=/; HttpOnly; SameSite=Strict${SECURE_COOKIE ? '; Secure' : ''}; Max-Age=${12 * 3600}`,
    });
  },
  'GET /api/me': async (req, res, s) => send(res, 200, { participant: { code: s.code, day: s.day } }),
  'POST /api/ai': async (req, res, s) => {
    const b = aiRequest(await readJson(req, MAX_AI));
    const built = await createRuntime().build(b);
    if (!built) return send(res, 400, { code: 'invalid_vars', message: '요청할 내용이 없음' });
    try {
      const r = await gateway('/v1/ai/messages', { sessionToken: s.token, body: {
        messages: [{ role: 'user', content: built.prompt + JSON_RULE }], maxTokens: 8000, format: 'json', label: b.fn,
      } });
      if (!r.json || typeof r.json !== 'object') return send(res, 502, { code: 'invalid_json' });
      send(res, 200, { result: r.json, used: built.used });
    } catch (e) {
      if (e.code === 'output_invalid') return send(res, 502, { code: 'invalid_json' });
      throw e;
    }
  },
};

async function serveFile(res, file, type) {
  try { send(res, 200, await readFile(file), type, { 'Cache-Control': 'public, max-age=3600' }); }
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
    if (req.method !== 'GET') return send(res, 405, { code: 'method_not_allowed' });
    if (url.pathname.startsWith('/vendor/')) {
      const rel = VENDOR[url.pathname.slice('/vendor/'.length)];
      return rel ? serveFile(res, path.join(MODULES, rel), TYPES['.js']) : send(res, 404, 'Not found', 'text/plain; charset=utf-8');
    }
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!['index.html', 'hero.jpg', 'head.jpg'].includes(name)) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
    return serveFile(res, path.join(PUBLIC, name), TYPES[path.extname(name)]);
  } catch (e) {
    console.error('[app]', e.code || '', e.message);
    send(res, e.status || 500, { code: e.code || 'server', message: e.status && e.status < 500 ? e.message : '일시적인 오류입니다' });
  }
});
if (process.argv[1] === fileURLToPath(import.meta.url)) server.listen(PORT, () => console.log(`listening on ${PORT}`));
