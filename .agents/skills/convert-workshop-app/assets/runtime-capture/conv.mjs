// 런타임 캡처 변환기 — 큰 단일 HTML 앱(프롬프트가 화면 로직과 얽힌 앱)을 moco 컨테이너 앱으로 옮긴다.
// 처음 만든 대상은 PSI 역량 스튜디오다. 다른 앱에 쓸 때 고칠 곳은 "[앱마다]" 표시를 본다:
//   원본 HTML 경로와 <script> 시작 표식, TARGETS(AI 함수 목록), LOOP_INDEX, STUBS(화면·저장 함수), PROMPT_CONSTS,
//   브라우저에서 지울 선언 목록, VENDOR(CDN → /vendor), 이미지·시작 코드 치환.
// 준비: npm install --prefix <작업 폴더>/tools acorn@8.14.0 acorn-walk@8.3.4  (작업 폴더에만 설치)
// 사용: node conv.mjs <원본 폴더> <출력 폴더>   → 출력/public/index.html, 출력/server/studio-prompts.mjs
// - 서버: 원본의 AI 함수와 그 함수가 쓰는 순수 함수를 그대로 옮기고, ai() 호출 지점에서 완성된 프롬프트만 꺼낸다.
// - 브라우저: 프롬프트 문자열·RULES·STYLE·소스 조립을 지우고, 어떤 함수의 몇 번째 호출인지와 데이터만 보낸다.
// - 고객 자료(Pool, 내장 사전)는 어디에도 넣지 않는다.
import { parse } from 'acorn';
import * as walk from 'acorn-walk';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import path from 'node:path';

const [, , SRC, OUT] = process.argv;
const html = readFileSync(path.join(SRC, 'src/studio.src.html'), 'utf8'); // [앱마다] 원본 HTML
const open = html.indexOf('<script>\nconst HERO_IMG');
const close = html.lastIndexOf('</script>');
const head = html.slice(0, open);
const script = html.slice(open + '<script>'.length, close);
const ast = parse(script, { ecmaVersion: 'latest', sourceType: 'script' });

const TARGETS = [ // [앱마다] ai()를 부르는 함수들
  'recommendComps', 'genIndicators', 'genMoreIndicators', 'genSkills', 'fillPerfs', 'extractFromMaterial', 'aiCasesFor',
  'fillTasks', 'matchTasks', 'reviewPS', 'classifyComps', 'adaptLegacy', 'checkCases', 'fillLevelKeys', 'aiReview', 'aiImport'];
const LOOP_INDEX = { extractFromMaterial: 'i' };
// 서버 런타임이 대신 제공하는 이름 (DOM·저장·화면)
const STUBS = new Set([ // [앱마다] 화면·저장·DOM 함수
  'S', '$', 'render', 'softRender', 'toast', 'touch', 'saveNow', 'setSave', 'Store', 'ai', 'getSample', 'samplePromise',
  'serverSample', 'saveFile', 'loadScript', 'BUILTIN', 'Pool', 'saveTimer', 'saveChain']);
const PROMPT_CONSTS = ['RULES', 'STYLE'];

/* ---------- 최상위 선언 ---------- */
const decls = new Map(); // name -> node
const extraByOwner = new Map(); // name -> [ExpressionStatement nodes like STEP_DEFS.revsum = ...]
for (const n of ast.body) {
  if (n.type === 'FunctionDeclaration') decls.set(n.id.name, n);
  else if (n.type === 'VariableDeclaration') for (const d of n.declarations) if (d.id.type === 'Identifier') decls.set(d.id.name, n);
  else if (n.type === 'ExpressionStatement' && n.expression.type === 'AssignmentExpression' && n.expression.left.type === 'MemberExpression'
    && n.expression.left.object.type === 'Identifier') {
    const o = n.expression.left.object.name; extraByOwner.set(o, [...(extraByOwner.get(o) || []), n]);
  }
}
const idents = node => { const s = new Set(); walk.full(node, x => { if (x.type === 'Identifier') s.add(x.name); }); return s; };

/* ---------- 서버: 의존 함수 모으기 ---------- */
const need = new Set();
const queue = [...TARGETS, ...PROMPT_CONSTS, 'buildSources', 'rankChunks', 'grams', 'queryWeights', 'STOP'];
while (queue.length) {
  const name = queue.pop();
  if (need.has(name) || STUBS.has(name) || !decls.has(name)) continue;
  need.add(name);
  for (const id of idents(decls.get(name))) if (!need.has(id)) queue.push(id);
  for (const e of extraByOwner.get(name) || []) for (const id of idents(e)) if (!need.has(id)) queue.push(id);
}
const serverNodes = [...new Set(ast.body.filter(n =>
  (n.type === 'FunctionDeclaration' && need.has(n.id.name))
  || (n.type === 'VariableDeclaration' && n.declarations.some(d => d.id.type === 'Identifier' && need.has(d.id.name)))
  || (n.type === 'ExpressionStatement' && n.expression.type === 'AssignmentExpression' && n.expression.left.type === 'MemberExpression'
    && n.expression.left.object.type === 'Identifier' && need.has(n.expression.left.object.name))))];
const serverDefs = serverNodes.map(n => script.slice(n.start, n.end)).join('\n')
  .replace(/^async function buildSources\(/m, 'async function buildSources0(');

const server = `// 자동 생성: tools/conv.mjs — 원본 역량 스튜디오의 AI 함수와 프롬프트(서버 전용). 직접 고치지 말고 변환기를 고친다.
// 요청마다 새 런타임을 만들어 참가자 사이에 상태가 섞이지 않게 한다.
class Captured { constructor(prompt, used) { this.prompt = prompt; this.used = used; } }

export function createRuntime() {
  let S = null, CALL = { target: 0, n: 0 }, LAST_USED = [];
  const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
  const window = {};
  const $ = () => null, render = () => {}, softRender = () => {}, toast = () => {}, touch = () => {}, saveNow = () => {}, setSave = () => {};
  const Store = { mode: 'local', put: async () => {}, del: async () => {}, watchMaterials() {} };
  const BUILTIN = [];
  const Pool = { chunks: [], index: null, load: async () => {} };
  async function ai(key, label, prompt) {
    if (CALL.n++ === CALL.target) throw new Captured(String(prompt) + STYLE, LAST_USED);
    return {};
  }
  async function buildSources(...a) { const r = await buildSources0(...a); LAST_USED = r.used; return r; }

${serverDefs.split('\n').map(l => '  ' + l).join('\n')}

  const FNS = { ${TARGETS.join(', ')} };
  return {
    names: Object.keys(FNS),
    async build({ fn, args, callIndex, p, sources, materials }) {
      S = { p, sources: sources || [], materials: materials || [], projects: [], busy: null, ask: null, step: 1, view: 'project', loaded: {} };
      const real = (args || []).map(a => (a && typeof a === 'object' && a.__comp ? p.comps.find(c => c.id === a.__comp) : a));
      if (real.some(a => a === undefined)) return null;
      CALL = { target: callIndex || 0, n: 0 };
      try { await FNS[fn](...real); } catch (e) { if (e instanceof Captured) return { prompt: e.prompt, used: e.used || [] }; throw e; }
      return null;
    },
  };
}
`;

/* ---------- 브라우저: 프롬프트 지우기 ---------- */
const edits = []; // [start, end, text]
const fnNodes = new Map();
for (const n of ast.body) if (n.type === 'FunctionDeclaration' && TARGETS.includes(n.id.name)) fnNodes.set(n.id.name, n);
for (const [name, fn] of fnNodes) {
  const params = fn.params.map(x => (x.type === 'AssignmentPattern' ? x.left.name : x.name));
  const argList = `[${params.map(x => `aiArg(${x})`).join(', ')}]`;
  walk.ancestor(fn.body, {
    CallExpression(node) {
      if (node.callee.type === 'Identifier' && node.callee.name === 'ai' && node.arguments.length >= 3) {
        const a = node.arguments[2];
        edits.push([a.start, a.end, `aiCtx('${name}', ${argList}, ${LOOP_INDEX[name] || 0})`]);
      }
    },
    VariableDeclaration(node) {
      for (const d of node.declarations) {
        if (d.id.type !== 'Identifier' || !d.init) continue;
        if (['prompt', 'head'].includes(d.id.name)) {
          if (node.declarations.length !== 1) throw new Error(`${name}: prompt 선언이 여러 개`);
          edits.push([node.start, node.end, '']);
        } else if (d.id.name === 'src' && d.init.type === 'AwaitExpression' && d.init.argument.callee?.name === 'buildSources') {
          edits.push([d.init.start, d.init.end, 'aiSrc()']);
        }
      }
    },
    ExpressionStatement(node) {
      const e = node.expression;
      if (e.type === 'AssignmentExpression' && e.left.type === 'Identifier' && e.left.name === 'prompt') edits.push([node.start, node.end, '']);
    },
  });
}
// 프롬프트 상수·소스 조립·Pool·기존 AI 연결은 브라우저에서 뺀다
for (const name of [...PROMPT_CONSTS, 'buildSources', 'Pool', 'getSample', 'serverSample', 'samplePromise', 'ai']) {
  const n = decls.get(name); if (!n) throw new Error('선언 없음 ' + name);
  edits.push([n.start, n.end, name === 'ai' ? BROWSER_AI() : '']);
}
function BROWSER_AI() {
  return `/* AI: 프롬프트는 서버에서 만든다. 브라우저는 어떤 기능의 몇 번째 호출인지와 데이터만 보낸다 */
let LAST_SRC = null;
const aiSrc = () => (LAST_SRC = { used: [] });
const aiArg = v => v && typeof v === 'object' ? (S.p?.comps?.includes(v) ? { __comp: v.id } : (v.bulk || v.ctls) ? {} : JSON.parse(JSON.stringify(v))) : v;
const aiCtx = (fn, args, idx) => { const src = LAST_SRC; LAST_SRC = null; return { fn, args, idx, src }; };
async function ai(key, label, ctx, opt = {}) {
  const ctl = new AbortController(); const bulk = opt.bulk;
  if (bulk) { if (bulk.stopped) return null; bulk.ctls.add(ctl); } else { S.busy = { key, label, ctl }; render(); }
  try {
    let res;
    try {
      res = await fetch('/api/ai', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal,
        body: JSON.stringify({ fn: ctx.fn, args: ctx.args, callIndex: ctx.idx, p: S.p,
          sources: S.sources.filter(s => (S.p.sourceIds || []).includes(s.id)).map(s => ({ id: s.id, title: s.title, kind: s.kind, text: s.text })),
          materials: S.materials.filter(m => m.projectId === S.p.id) }) });
    } catch (e) { if (e?.name === 'AbortError') throw { code: 'cancelled' }; throw { code: 'network' }; }
    const d = await res.json().catch(() => ({}));
    if (res.status === 401) { setTimeout(() => location.reload(), 1500); throw { code: 'session_expired' }; }
    if (!res.ok) throw { code: d.code || 'server', message: d.message };
    if (ctx.src) ctx.src.used.push(...(d.used || []));
    return d.result;
  }
  catch (e) {
    const m = e?.code === 'budget_exceeded' ? '이 워크숍의 AI 사용 한도에 도달했습니다. 진행자에게 알려 주세요.' : e?.code === 'closed' ? '워크숍이 종료되었습니다.' : aiErr(e);
    if (bulk) { if (['rate_limited', 'session_expired', 'budget_exceeded', 'closed'].includes(e?.code)) { if (!bulk.stopped && m) toast(m, 'err'); bulk.stopped = true; bulk.ctls.forEach(c => c.abort()); } else if (m && !bulk.stopped) toast(m, 'err'); }
    else if (m) toast(m, 'err');
    return null;
  }
  finally { if (bulk) bulk.ctls.delete(ctl); else { S.busy = null; render(); } }
}`;
}
edits.sort((a, b) => b[0] - a[0]);
for (let i = 1; i < edits.length; i++) if (edits[i][1] > edits[i - 1][0]) throw new Error('편집 범위가 겹침 ' + JSON.stringify(edits[i]));
let browser = script;
for (const [s, e, t] of edits) browser = browser.slice(0, s) + t + browser.slice(e);

const VENDOR = { // [앱마다] 원본의 CDN 주소 → 이미지 안 경로
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js': '/vendor/xlsx.full.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js': '/vendor/jszip.min.js',
  'https://cdn.jsdelivr.net/npm/mammoth@1.6.0/mammoth.browser.min.js': '/vendor/mammoth.browser.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js': '/vendor/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js': '/vendor/pdf.worker.min.js',
};
for (const [from, to] of Object.entries(VENDOR)) browser = browser.split(from).join(to);
browser = browser
  .replace('const HERO_IMG = "data:image/jpeg;base64,__HERO__";', 'const HERO_IMG = "/hero.jpg";')
  .replace('const HEAD_IMG = "data:image/jpeg;base64,__HEAD__";', 'const HEAD_IMG = "/head.jpg";')
  .replace(/getDocument\(\{/g, 'getDocument({ isEvalSupported: false, ')
  .replace(/\nrender\(\);\nStore\.init\(\);\ngetSample\(\);\nsetTimeout\(\(\) => \{ if \(BUILTIN[^\n]*\n\s*$/, '\n(async () => { await mocoGate(); render(); Store.init(); })();\n');
if (!browser.includes('mocoGate()')) throw new Error('시작 코드를 찾지 못함');
if (/https:\/\/(cdnjs|cdn\.jsdelivr)/.test(browser)) throw new Error('외부 CDN 주소가 남음');

const GATE = readFileSync(new URL('./gate.js', import.meta.url), 'utf8');
const page = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
</head><body>
${head
  .replace(/<link rel="preconnect"[^\n]*\n/g, '')
  .replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^\n]*\n/, '')
  .replace(/<script type="application\/json" id="builtin-sources">__BUILTIN__<\/script>\n/, '')
  .replace(/<script type="application\/octet-stream" id="pool-data">__POOL__<\/script>\n/, '')}<script>
${GATE}
${browser}</script>
</body></html>
`;
if (/__POOL__|__BUILTIN__|fonts\.googleapis/.test(page)) throw new Error('고객 자료 자리표시자나 외부 글꼴이 남음');

mkdirSync(path.join(OUT, 'public'), { recursive: true });
mkdirSync(path.join(OUT, 'server'), { recursive: true });
writeFileSync(path.join(OUT, 'public/index.html'), page);
writeFileSync(path.join(OUT, 'server/studio-prompts.mjs'), server);
copyFileSync(path.join(SRC, 'src/assets/hero.jpg'), path.join(OUT, 'public/hero.jpg'));
copyFileSync(path.join(SRC, 'src/assets/head.jpg'), path.join(OUT, 'public/head.jpg'));
console.log(`브라우저 편집 ${edits.length}곳, 서버 함수 ${need.size}개, page ${page.length.toLocaleString()}자, server ${server.length.toLocaleString()}자`);
