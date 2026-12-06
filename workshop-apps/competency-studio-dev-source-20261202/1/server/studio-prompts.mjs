// 자동 생성: tools/conv.mjs — 원본 역량 스튜디오의 AI 함수와 프롬프트(서버 전용). 직접 고치지 말고 변환기를 고친다.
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

  const uid = (p = 'x') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const FLOWS = { design: ['job', 'comps', 'ind', 'review', 'skills', 'sum'], review: ['import', 'review', 'sum'] };
  const flowOf = p => FLOWS[p?.mode === 'review' ? 'review' : 'design'];
  const stepNo = (p, id) => flowOf(p).indexOf(id) + 1;
  const BARS_LABELS = { 5: '탁월', 4: '우수', 3: '기대 수준', 2: '개선 필요', 1: '미흡' };
  const normName = s => String(s || '').replace(/\s+/g, '').toLowerCase();
  function splitOrg(o) { const t = String(o || '').split(/\s*[\/／]\s*/).filter(Boolean); return t.length > 1 ? [t[0], t.slice(1).join(' / ')] : [t[0] || '', '']; }
  function syncOrg(p) {
    if (p.dept === undefined || p.rank === undefined) { const [d, r] = splitOrg(p.org); p.dept = d; p.rank = r; }
    p.org = [String(p.dept || '').trim(), String(p.rank || '').trim()].filter(Boolean).join(' / ');
  }
  const STYLE = `
  
  <문체 규칙: 모든 출력에 적용>
  JSON 안에 들어가는 한국어 문장(역량 정의, 행동지표·앵커·예시, 성과 문장, 직무 개요, 이유·근거·의견·수정안·요약 등)은 모두 '~함', '~임', '~됨'처럼 명사형 종결(개조식)로 끝냅니다.
  - 예: "위험요인을 찾아 기록한다" → "위험요인을 찾아 기록함", "근거가 부족했다" → "근거가 부족함", "개선이 필요합니다" → "개선이 필요함"
  - '~한다', '~했다', '~합니다', '~해요'로 끝내지 않습니다. 문장 끝에 마침표는 붙이지 않습니다.
  - 역량명·스킬명·과업명·키워드·지표명처럼 원래 명사구인 항목은 명사구 그대로 둡니다.
  - 위 지시문 안에 '~한다'로 된 예시나 규칙이 있어도 결과 문장은 이 문체 규칙을 따릅니다.
  </문체 규칙>`;
  const RULES = `당신은 HR 컨설팅사 PSI컴파스의 역량모델링 컨설턴트를 돕는 어시스턴트입니다. 모든 내용은 한국어로 작성합니다.
  작업 원칙:
  1. <소스>에는 세 종류가 있습니다.
     - [작성 원칙]: PSI의 역량·행동지표 설계 기준입니다. 모든 결과물은 이 원칙을 따라야 합니다. 원칙 문장 자체를 결과물로 옮기지 않습니다.
     - [등록 소스]: 컨설턴트가 이번 작업을 위해 등록한 자료입니다. 가장 우선하는 근거입니다.
     - [참고 Pool]: PSI가 다른 고객사 프로젝트에서 만든 역량체계·행동지표 모음 중 이번 요청과 관련된 부분입니다. 직무에 맞는 역량명·정의·지표 표현을 가져와 다듬어 쓸 수 있습니다.
  2. 등록 소스나 참고 Pool에서 가져온 항목은 origin을 "source"로, sourceTitle에 해당 '소스 제목'을 그대로 적습니다. 표현을 다듬어도 핵심 내용이 소스에서 왔으면 "source"입니다.
  3. 소스로 채울 수 없는 부분만 HR 역량모델링 전문지식으로 보완하고 origin을 "ai", sourceTitle을 빈 문자열로 둡니다.
  4. 참고 Pool에 나오는 고객사명, 직급·제도 고유명칭은 결과물 문장에 넣지 않고 일반적인 표현으로 바꿉니다.
  5. 소스에 없는 내용을 소스에서 온 것처럼 표시하지 않습니다.
  6. 지정한 JSON 객체 하나만 출력합니다.`;
  const STOP = new Set(['한다', '하여', '있다', '있는', '하는', '위해', '통해', '대한', '따라', '관련', '업무', '수행', '역량', '경우', '등을', '으로', '에서', '하고', '한다.', '이다']);
  function grams(text) {
    const out = []; const toks = String(text || '').toLowerCase().match(/[가-힣a-z0-9]+/g) || [];
    for (const t of toks) {
      if (t.length < 2) continue;
      for (let i = 0; i < t.length - 1; i++) { const g = t.slice(i, i + 2); if (!STOP.has(g)) out.push(g); }
    }
    return out;
  }
  function queryWeights(parts) {
    const qw = new Map();
    for (const { text, w } of parts) for (const g of new Set(grams(text))) qw.set(g, Math.max(qw.get(g) || 0, w));
    return qw;
  }
  function rankChunks(chunks, parts, budget, perTitle = 4, index) {
    const qw = queryWeights(parts); const N = chunks.length; if (!N || !qw.size) return [];
    const score = new Float64Array(N);
    if (index) {
      for (const [g, w] of qw) { const list = index.get(g); if (!list || list.length > N * 0.3) continue; const idf = Math.log(1 + N / list.length); for (const i of list) score[i] += w * idf; }
    } else {
      const df = new Map(); const sets = chunks.map(c => new Set(grams(c.x)));
      for (const g of qw.keys()) df.set(g, sets.reduce((a, s) => a + (s.has(g) ? 1 : 0), 0));
      sets.forEach((s, i) => { for (const [g, w] of qw) if (s.has(g)) score[i] += w * Math.log(1 + N / Math.max(1, df.get(g))); });
    }
    const order = [...score.keys()].filter(i => score[i] > 0).sort((a, b) => score[b] / (1 + chunks[b].x.length / 2500) - score[a] / (1 + chunks[a].x.length / 2500) || a - b);
    const per = new Map(); const picked = []; let used = 0;
    for (const i of order) {
      const c = chunks[i]; const n = per.get(c.s) || 0;
      if (n >= perTitle || used + c.x.length > budget) continue;
      per.set(c.s, n + 1); picked.push(i); used += c.x.length;
      if (used > budget * 0.95) break;
    }
    return picked.sort((a, b) => a - b).map(i => chunks[i]);
  }
  const activeBuiltin = p => BUILTIN.filter(s => !(p.builtinOff || []).includes(s.id));
  async function buildSources0(p, parts, opt = {}) {
    const blocks = [], used = [];
    const on = activeBuiltin(p);
    on.filter(s => s.mode !== 'search').forEach(s => blocks.push(`### [작성 원칙] ${s.title}\n${s.text}`));
    if (opt.pool !== false && on.some(s => s.mode === 'search')) {
      await Pool.load();
      if (Pool.chunks?.length) {
        const hits = rankChunks(Pool.chunks, parts, 18000, 4, Pool.index);
        const by = new Map(); hits.forEach(h => { if (!by.has(h.s)) by.set(h.s, { h: h.h, xs: [] }); by.get(h.s).xs.push(h.x); });
        for (const [s, v] of by) { blocks.push(`### [참고 Pool] 소스 제목: ${s}\n(열 구성: ${v.h})\n${v.xs.join('\n…\n')}`); used.push(s); }
      }
    }
    const mine = S.sources.filter(s => p.sourceIds.includes(s.id));
    const total = mine.reduce((a, s) => a + (s.text || '').length, 0);
    if (total && total <= 15000) mine.forEach(s => { blocks.push(`### [등록 소스] 소스 제목: ${s.title} (유형: ${s.kind})\n${s.text}`); used.push(s.title); });
    else if (total) {
      const chunks = []; mine.forEach(s => { let buf = []; let n = 0; for (const ln of String(s.text).split('\n')) { if (n + ln.length > 900 && buf.length) { chunks.push({ s: s.title, k: s.kind, x: buf.join('\n') }); buf = []; n = 0; } buf.push(ln); n += ln.length + 1; } if (buf.length) chunks.push({ s: s.title, k: s.kind, x: buf.join('\n') }); });
      const hits = rankChunks(chunks, parts, 15000, 12);
      const by = new Map(); hits.forEach(h => { if (!by.has(h.s)) by.set(h.s, { k: h.k, xs: [] }); by.get(h.s).xs.push(h.x); });
      for (const [s, v] of by) { blocks.push(`### [등록 소스] 소스 제목: ${s} (유형: ${v.k}, 관련 부분 발췌)\n${v.xs.join('\n…\n')}`); used.push(s); }
    }
    return { text: blocks.join('\n\n') || '(사용할 소스 없음. 모든 항목의 origin은 "ai"로 표시합니다.)', used };
  }
  const LEVELS = { '3': [{ score: 3, label: '전문' }, { score: 2, label: '심화' }, { score: 1, label: '기본' }], '5': [5, 4, 3, 2, 1].map(s => ({ score: s, label: BARS_LABELS[s] })) };
  const schemeOf = c => c.levels || (c.bars?.scheme) || (c.bars?.levels?.length === 5 ? '5' : '3');
  const levelDefs = c => LEVELS[schemeOf(c)] || (c.bars?.levels || []).map(l => ({ score: l.score, label: l.label }));
  const perfKey = (p, id) => 'P' + (p.perfs.findIndex(f => f.id === id) + 1);
  const keyToId = (p, k) => p.perfs[parseInt(String(k).replace(/\D/g, ''), 10) - 1]?.id;
  const perfLines = p => p.perfs.filter(f => f.title.trim()).map((f, i) => `P${i + 1}: ${f.title}${f.detail ? ' — ' + f.detail : ''}`).join('\n');
  function compBlock(p, c) {
    const linked = (c.perfIds || []).map(id => { const f = p.perfs.find(x => x.id === id); return f ? `${perfKey(p, id)}: ${f.title}` : ''; }).filter(Boolean);
    const tk = (c.taskIds || []).map(id => { const i = (p.tasks || []).findIndex(t => t.id === id); return i >= 0 ? `${tKey(i)}: ${p.tasks[i].text}` : ''; }).filter(Boolean);
    return `역량명: ${c.name}\n정의: ${c.definition || '-'}\n연결 성과: ${linked.join(' / ') || '-'}${tk.length ? `\n연계 과업: ${tk.join(' / ')}` : ''}\n직무: ${p.job}${p.org ? ' (' + p.org + ')' : ''}`;
  }
  const clean = s => String(s ?? '').trim();
  const normOrigin = o => (['source', 'case', 'ai'].includes(o) ? o : 'ai');
  async function recommendComps() {
    const p = S.p;
    const keep = p.comps;
    const more = keep.length > 0;
    const src = await buildSources(p, [{ text: p.job, w: 3 }, { text: p.org, w: 1 }, { text: p.jobDesc, w: 1.5 }, { text: p.perfs.map(f => f.title + ' ' + f.detail).join(' '), w: 2 }]);
    const prompt = `${RULES}
  
  <소스>
  ${src.text}
  </소스>
  
  <직무 정보>
  직무명: ${p.job}
  조직·직급: ${p.org || '-'}
  직무 개요: ${p.jobDesc || '-'}
  핵심 성과:
  ${perfLines(p)}${taskLines(p) ? `
  과업:
  ${taskLines(p)}` : ''}
  </직무 정보>
  ${(p.caseBank || []).length ? `
  <인터뷰·자료에서 확인된 행동 사례>
  ${p.caseBank.slice(0, 30).map(k => `- ${k.title}${k.keywords.length ? ' [' + k.keywords.join(', ') + ']' : ''}: ${k.action}`).join('\n').slice(0, 6000)}
  </인터뷰·자료에서 확인된 행동 사례>
  위 사례에서 반복해서 드러나는 행동을 역량 추천의 근거로 함께 활용합니다.
  ` : ''}
  <과제>
  ${more ? `이미 추천된 역량 목록이 있습니다. 이 목록은 그대로 두고, 목록에 없는 역량을 4~6개 추가로 추천하세요.
  - 이미 있는 역량과 같거나 의미가 비슷한 역량은 추천하지 않습니다: ${keep.map(c => c.name).join(', ')}
  - 특히 기존 목록이 충분히 받치지 못하는 성과가 있으면 그 성과를 내는 데 결정적인 역량을 우선 추천합니다.` : `이 직무가 위 핵심 성과를 내기 위해 관리해야 할 역량을 8~10개 추천하세요.`}
  - 반드시 성과에서 출발합니다. 성과마다 "이 성과를 내는 사람과 못 내는 사람을 가르는 행동은 무엇인가"를 먼저 따져 보고, 그 행동을 묶어 역량으로 정합니다. 소스는 그 다음에 역량명·정의 표현을 다듬는 데 씁니다.
  - 소스의 역량사전에 같은 의미의 역량이 있으면 그 역량명과 정의를 씁니다. 그러나 소스에 없더라도 이 직무의 성과에 결정적인 역량은 반드시 포함하고 basis를 "perf"로 둡니다. 소스에 있는 역량이라도 이 직무의 성과와 연결이 약하면 추천하지 않습니다.
  - ${more ? '추가 추천 중 최소 2개' : '전체 중 최소 3개'}는 이 직무 고유의 성과에서 직접 도출한 역량(basis "perf")이어야 합니다. 일반적인 공통역량(소통, 협업, 책임감 등)만으로 채우지 않습니다.
  - 모든 핵심 성과가 최소 1개 이상의 "핵심" 역량과 연결되게 합니다.
  - 각 역량이 기여하는 성과를 P번호로 1~3개 연결합니다.${taskLines(p) ? '\n- 각 역량이 실제로 발휘되는 과업을 T번호로 1~3개 연결합니다.' : ''}
  - 의미가 겹치는 역량은 하나로 합칩니다. 성과 달성에 직접 영향이 큰 역량은 priority를 "핵심", 나머지는 "권장"으로 둡니다.
  </과제>
  
  출력 형식:
  {"competencies":[{"name":"역량명","definition":"정의 1문장","why":"이 직무의 성과에 필요한 이유 1문장","perfs":["P1"],${taskLines(p) ? '"tasks":["T01"],' : ''}"priority":"핵심","basis":"perf","origin":"ai","sourceTitle":""}]}`;
    const r = await ai('comps', more ? '기존 목록은 그대로 두고 추가할 역량을 찾고 있어요' : '컴파스 메이트가 소스에서 역량을 찾고 있어요', prompt);
    if (!r || !Array.isArray(r.competencies)) { if (r) toast('추천 결과를 읽지 못했습니다. 다시 시도해 주세요.', 'err'); return; }
    const names = new Set(keep.map(c => normName(c.name)));
    const fresh = r.competencies.filter(x => clean(x.name) && !names.has(normName(x.name))).map(x => ({ isNew: more,
      id: uid('c'), name: clean(x.name), definition: clean(x.definition), why: clean(x.why),
      perfIds: (x.perfs || []).map(k => keyToId(p, k)).filter(Boolean), taskIds: [...new Set((x.tasks || []).map(k => taskKeyToId(p, k)).filter(Boolean))], priority: x.priority === '핵심' ? '핵심' : '권장',
      origin: x.origin === 'source' ? 'source' : 'ai', sourceTitle: clean(x.sourceTitle), selected: false, by: 'ai', aiName: clean(x.name), aiDef: clean(x.definition), basis: x.basis === 'perf' ? 'perf' : 'source',
      cases: [], scale: 'BARS', bos: null, bars: null, links: {}, skills: [],
    }));
    fresh.sort((a, b) => (a.priority === '핵심' ? 0 : 1) - (b.priority === '핵심' ? 0 : 1) || (a.basis === 'perf' ? 0 : 1) - (b.basis === 'perf' ? 0 : 1));
    keep.forEach(c => c.isNew = false);
    p.compRefs = [...new Set([...(more ? p.compRefs || [] : []), ...src.used])];
    p.comps = [...keep, ...fresh]; S.ask = null; S.step = stepNo(p, 'comps'); p.step = Math.max(p.step, S.step); touch(); render();
    if (more) toast(fresh.length ? `기존 목록은 그대로 두고 ${fresh.length}개를 아래에 추가했습니다.` : '새로 추가할 만한 역량을 찾지 못했습니다.');
  }
  async function genIndicators(c, mode = 'new') {
    const p = S.p;
    if (mode === 'more') return genMoreIndicators(c);
    const src = await buildSources(p, indParts(p, c));
    const head = `${RULES}
  
  <소스>
  ${src.text}
  </소스>
  
  <역량>
  ${compBlock(p, c)}
  </역량>
  
  <현업 사례>
  ${caseBlock(c)}
  </현업 사례>
  
  <다른 선택 역량>
  ${otherComps(c)}
  </다른 선택 역량>
  `;
    let prompt;
    if (c.scale === 'BOS') {
      prompt = head + `
  <과제>
  BOS(행동관찰척도)용 행동지표를 6~8개 작성하세요.
  - 소스에 이 역량의 행동지표가 있으면 우선 활용합니다(origin "source").
  - 잘한 사례는 그 사례에서 드러난 효과적 행동을, 부족한 사례는 그 사례에서 빠져 있던 바람직한 행동을 긍정형 지표로 씁니다. 사례에서 끌어낸 지표는 origin "case", 그 밖의 보완은 "ai"입니다.
  - 이 역량과 관련이 약한 사례는 지표 작성에 쓰지 않고 caseCheck에 relevant false로 표시합니다. 더 맞는 역량이 '다른 선택 역량'에 있으면 그 이름을, 없으면 새 역량명을 better에 적습니다.
  - 한 문장에 관찰 가능한 행동 하나만 담고 "~함"으로 끝냅니다. "및", "그리고"로 두 행동을 묶지 않습니다.
  - 평가자가 빈도(거의 하지 않음~항상 함)로 응답할 수 있는 문장으로 씁니다.
  - 사례 속 고유명사와 수치는 일반화합니다.
  </과제>
  
  출력 형식:
  {"items":[{"text":"행동지표 문장","origin":"case","sourceTitle":""}],"note":"지표 구성에 대한 한 줄 코멘트","caseCheck":[{"case":"K1","relevant":true,"better":"","reason":"한 문장"}]}`;
    } else {
      const scheme = schemeOf(c); const L = levelDefs(c);
      prompt = head + `
  <과제>
  BARS(행동기준평정척도)용 수준별 행동앵커를 작성하세요.
  수준 체계: ${scheme === '3' ? '3수준 — 1 기본(기준 적용), 2 심화(비교·조정), 3 전문(통합적 판단과 운영·구조의 고도화)' : scheme === '5' ? '5점 — 1 핵심요소 결여, 2 부분적 수행, 3 안정적 수행(기대 기준행동), 4 복합·정교한 수행, 5 해당 역량 본질의 고도화' : `${L.length}수준 — ${L.map(l => l.score + (l.label ? ' ' + l.label : '')).join(', ')}`}
  - 먼저 [작성 원칙]에 따라 이 역량의 작동 유형(수행형/분석형/설계형/전략형, 일반역량이면 "일반역량")을 정합니다.
  - 수준 차이를 가장 잘 보여주는 주평가축 1개와, 수준 일관성 검토에 쓸 보조 평가축 2~3개를 정합니다.
  - 각 수준은 주평가축에서 판단과 수행 방식이 어떻게 달라지는지를 관찰 가능한 행동 1~2문장으로 씁니다.
  - 업무량, 연차, 직급, 권한, 사업 규모, 빈도, 적극성의 정도로 수준을 나누지 않습니다. 직급과 관계없이 누구나 자기 업무 범위에서 최고 수준을 보일 수 있게 씁니다.
  - 낮은 수준은 아무것도 하지 않는 상태가 아니라 기본 행동은 하지만 핵심 요소가 결여된 현실적 행동으로 씁니다.
  - 등록 소스나 참고 Pool의 수준별 지표를 활용하면 origin "source", 사례에서 끌어낸 앵커는 "case", 그 밖의 보완은 "ai"입니다.
  - 사례 속 고유명사와 수치는 일반화합니다.
  - 각 수준에 key를 붙입니다. key는 그 수준이 다른 수준과 구분되는 기준을 6~14자로 줄인 키워드입니다(예: "체크리스트 기준 확인", "비정상 작업까지 탐색"). 정도 표현이나 연차·직급은 쓰지 않습니다.
  - 잘한 사례는 높은 수준 앵커의 근거로, 부족한 사례는 낮은 수준(핵심요소가 빠진 행동) 앵커의 근거로 씁니다.
  - 각 사례가 어느 수준에 해당하는지 caseFits에 판단합니다. 사례가 없으면 빈 배열로 둡니다.
  - 이 역량과 관련이 약한 사례는 지표와 수준 판정에 쓰지 않고 caseCheck에 relevant false로 표시합니다. 더 맞는 역량이 '다른 선택 역량'에 있으면 그 이름을, 없으면 새 역량명을 better에 적습니다.
  - 마지막으로 [작성 원칙]의 수준 차이 검증 질문에 비추어 점검한 결과를 check에 한 문장으로 적습니다.
  </과제>
  
  출력 형식:
  {"type":"분석형","mainAxis":"주평가축 이름","subAxes":["보조 평가축"],"levels":[${L.map(l => `{"score":${l.score},"label":"${l.label}","key":"수준 구분 키워드","anchor":"행동 묘사","origin":"ai","sourceTitle":""}`).join(',')}],"caseFits":[{"case":"K1","score":${L[1].score},"reason":"판단 근거 한 문장"}],"caseCheck":[{"case":"K1","relevant":true,"better":"","reason":"한 문장"}],"check":"수준 차이 검증 결과 한 문장"}`;
    }
    const r = await ai('ind:' + c.id, `${c.name} 행동지표를 만들고 있어요`, prompt);
    if (!r) return;
    const cl = usableCases(c); const noCase = !cl.length;
    applyCaseCheck(c, r.caseCheck, cl);
    if (c.scale === 'BOS') {
      if (!Array.isArray(r.items)) return toast('지표를 읽지 못했습니다. 다시 시도해 주세요.', 'err');
      c.bos = { items: r.items.filter(x => clean(x.text)).map(x => ({ id: uid('i'), text: clean(x.text), aiText: clean(x.text), origin: normOrigin(x.origin), src: clean(x.sourceTitle) })), note: clean(r.note), noCase, refs: src.used };
    } else {
      if (!Array.isArray(r.levels)) return toast('지표를 읽지 못했습니다. 다시 시도해 주세요.', 'err');
      const scheme = schemeOf(c);
      const lv = levelDefs(c).map(d => { const x = r.levels.find(l => Number(l.score) === d.score) || {}; const key = clean(x.key); return { score: d.score, label: d.label, key, aiKey: key, anchor: clean(x.anchor), aiText: clean(x.anchor), origin: normOrigin(x.origin), src: clean(x.sourceTitle), examples: [] }; });
      const fits = (Array.isArray(r.caseFits) ? r.caseFits : []).map(f => { const k = cl[parseInt(String(f.case).replace(/\D/g, ''), 10) - 1]; const sc = Number(f.score); return k && levelDefs(c).some(d => d.score === sc) && !(k.check && k.check.relevant === false) ? { caseId: k.id, text: k.text, score: sc, reason: clean(f.reason) } : null; }).filter(Boolean);
      c.levels = scheme;
      c.bars = { scheme, type: clean(r.type), mainAxis: clean(r.mainAxis), subAxes: Array.isArray(r.subAxes) ? r.subAxes.map(clean).filter(Boolean) : [], levels: lv, caseFits: fits, caseFit: null, check: clean(r.check), noCase, refs: src.used };
    }
    if (S.cur === c.id) S.sub3 = 3;
    touch(); render();
  }
  const indParts = (p, c) => [{ text: c.name, w: 4 }, { text: c.definition, w: 2 }, { text: usableCases(c).map(k => k.text).join(' '), w: 1 }, { text: p.job, w: 1.5 }];
  async function genMoreIndicators(c) {
    const p = S.p;
    const src = await buildSources(p, indParts(p, c));
    const head = `${RULES}
  
  <소스>
  ${src.text}
  </소스>
  
  <역량>
  ${compBlock(p, c)}
  </역량>
  
  <현업 사례>
  ${caseBlock(c)}
  </현업 사례>
  `;
    if (c.scale === 'BOS') {
      const cur = c.bos.items.map((x, i) => `${i + 1}. ${x.text}`).join('\n');
      const prompt = head + `
  <이미 확정된 BOS 행동지표>
  ${cur}
  </이미 확정된 BOS 행동지표>
  
  <과제>
  위 확정 지표는 그대로 둡니다. 확정 지표와 같거나 비슷한 내용을 피하고, 이 역량의 다른 측면을 보여주는 BOS 행동지표를 3~4개 추가로 작성하세요.
  - 한 문장에 관찰 가능한 행동 하나만 담고 "~함"으로 끝냅니다.
  - 소스 근거는 origin "source", 사례에서 끌어낸 것은 "case", 그 밖의 보완은 "ai"입니다.
  </과제>
  
  출력 형식:
  {"items":[{"text":"행동지표 문장","origin":"ai","sourceTitle":""}]}`;
      const r = await ai('ind:' + c.id, '기존 지표는 그대로 두고 추가 지표를 찾고 있어요', prompt);
      if (!r) return;
      if (!Array.isArray(r.items)) return toast('지표를 읽지 못했습니다. 다시 시도해 주세요.', 'err');
      const have = new Set(c.bos.items.map(x => normName(x.text)));
      c.bos.items.forEach(x => x.isNew = false);
      const add = r.items.filter(x => clean(x.text) && !have.has(normName(x.text))).map(x => ({ id: uid('i'), text: clean(x.text), aiText: clean(x.text), origin: normOrigin(x.origin), src: clean(x.sourceTitle), isNew: true }));
      c.bos.items.push(...add);
      toast(add.length ? `기존 지표는 그대로 두고 ${add.length}개를 아래에 추가했습니다.` : '새로 추가할 지표를 찾지 못했습니다.');
    } else {
      const cur = c.bars.levels.map(l => `${l.score}점(${l.label}) 앵커: ${l.anchor}${(l.examples || []).length ? '\n  추가 예시: ' + l.examples.map(e => e.text).join(' / ') : ''}`).join('\n');
      const prompt = head + `
  <이미 확정된 BARS 수준별 앵커>
  ${cur}
  </이미 확정된 BARS 수준별 앵커>
  
  <과제>
  위 확정 앵커는 그대로 둡니다. 평가자가 수준을 판단할 때 참고할 수 있도록, 각 수준에 기존 앵커·예시와 겹치지 않는 추가 행동 예시를 1개씩 작성하세요.
  - 각 예시는 그 수준에서 관찰되는 구체적 행동 1문장입니다.
  - 소스 근거는 origin "source", 사례에서 끌어낸 것은 "case", 그 밖의 보완은 "ai"입니다.
  </과제>
  
  출력 형식:
  {"levels":[${c.bars.levels.map(l => `{"score":${l.score},"example":"행동 예시","origin":"ai","sourceTitle":""}`).join(',')}]}`;
      const r = await ai('ind:' + c.id, '기존 앵커는 그대로 두고 수준별 예시를 찾고 있어요', prompt);
      if (!r) return;
      if (!Array.isArray(r.levels)) return toast('지표를 읽지 못했습니다. 다시 시도해 주세요.', 'err');
      let n = 0;
      c.bars.levels.forEach(l => {
        l.examples = l.examples || []; l.examples.forEach(e => e.isNew = false);
        const x = r.levels.find(y => Number(y.score) === l.score);
        if (x && clean(x.example) && normName(x.example) !== normName(l.anchor) && !l.examples.some(e => normName(e.text) === normName(x.example))) {
          l.examples.push({ id: uid('e'), text: clean(x.example), aiText: clean(x.example), origin: normOrigin(x.origin), src: clean(x.sourceTitle), isNew: true }); n++;
        }
      });
      toast(n ? `앵커는 그대로 두고 수준별 행동 예시 ${n}개를 추가했습니다.` : '새로 추가할 예시를 찾지 못했습니다.');
    }
    touch(); render();
  }
  async function genSkills(c, quiet) {
    const p = S.p;
    const ind = indicatorText(c);
    const more = (c.skills || []).length > 0;
    const src = await buildSources(p, [{ text: c.name, w: 4 }, { text: c.definition, w: 2 }, { text: ind, w: 1 }, { text: p.job, w: 1.5 }, { text: '스킬 지식 기술 도구', w: 0.5 }]);
    const prompt = `${RULES}
  
  <소스>
  ${src.text}
  </소스>
  
  <역량>
  ${compBlock(p, c)}
  행동지표:
  ${ind || '-'}
  </역량>
  
  <직무의 전체 성과>
  ${perfLines(p)}
  </직무의 전체 성과>
  
  <과제>
  1) 이 역량이 각 성과(P번호)에 어떻게 기여하는지 1~2문장으로 설명합니다. 현재 연결된 성과를 우선 검토하고, 기여가 약하면 빼고, 연결되지 않았지만 기여가 큰 성과가 있으면 추가합니다.
  2) ${more ? `이미 있는 스킬 목록은 그대로 둡니다. 다음 스킬과 같거나 비슷한 것을 피하고, 이 역량에 필요한 스킬을 4~6개 추가로 제시합니다: ${c.skills.map(s => s.name).join(', ')}.` : '이 역량을 발휘하는 데 필요한 스킬을 8~10개 제시합니다.'} 스킬은 교육·훈련으로 익힐 수 있는 구체적 단위로 씁니다(예: "가격 협상 기법", "CRM 파이프라인 분석"). 역량명을 다시 쓰지 않습니다.
  - type은 "지식", "기술", "도구·방법" 중 하나입니다.
  - 소스(스킬 DB 등)에 있는 스킬명은 그대로 사용합니다.
  </과제>
  
  출력 형식:
  {"links":[{"perf":"P1","how":"기여 경로 1~2문장"}],"skills":[{"name":"스킬명","type":"기술","desc":"설명 1문장","origin":"source","sourceTitle":"근거 소스 제목"}]}`;
    const r = await ai('sk:' + c.id, more ? '기존 스킬은 그대로 두고 추가 스킬을 찾고 있어요' : `${c.name}에 필요한 스킬을 찾고 있어요`, prompt);
    if (!r) return false;
    if (Array.isArray(r.links)) {
      c.links = c.links || {};
      if (!more) {
        const links = {}; const ids = [];
        r.links.forEach(l => { const id = keyToId(p, l.perf); if (id && !ids.includes(id)) { ids.push(id); links[id] = clean(l.how); } });
        if (ids.length) { c.perfIds = ids; c.links = links; c.linkAi = { ...links }; }
      } else {
        // 추가 추천 때는 성과 연결을 바꾸지 않고, 비어 있는 기여 경로만 채움
        r.links.forEach(l => { const id = keyToId(p, l.perf); if (id && (c.perfIds || []).includes(id) && !clean(c.links[id])) { c.links[id] = clean(l.how); c.linkAi = { ...(c.linkAi || {}), [id]: c.links[id] }; } });
      }
    }
    let added = 0;
    if (Array.isArray(r.skills)) {
      const keep = c.skills || [];
      keep.forEach(s => s.isNew = false);
      const names = new Set(keep.map(s => normName(s.name)));
      const fresh = r.skills.filter(s => clean(s.name) && !names.has(normName(s.name))).map(s => ({
        id: uid('s'), name: clean(s.name), type: ['지식', '기술', '도구·방법'].includes(s.type) ? s.type : '기술',
        desc: clean(s.desc), aiText: clean(s.desc), origin: s.origin === 'source' ? 'source' : 'ai', src: clean(s.sourceTitle), selected: false, isNew: more,
      }));
      added = fresh.length; c.skills = [...keep, ...fresh]; c.skRefs = [...new Set([...(more ? c.skRefs || [] : []), ...src.used])];
    }
    if (more && !quiet) toast(added ? `기존 스킬은 그대로 두고 ${added}개를 추가했습니다.` : '새로 추가할 스킬을 찾지 못했습니다.');
    touch(); if (!quiet) render(); return true;
  }
  const selComps = () => (S.p?.comps || []).filter(c => c.selected);
  function indicatorText(c) {
    if (c.scale === 'BOS') return (c.bos?.items || []).map((x, i) => `${i + 1}. ${x.text}`).join('\n');
    return (c.bars?.levels || []).filter(l => l.anchor).map(l => `${l.score}점(${l.label}): ${l.anchor}`).join('\n');
  }
  async function fillPerfs() {
    const p = S.p;
    if (!p.job.trim()) { S.ask = { kind: 'nojob' }; render(); const el = $('#f-job'); el?.focus(); el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    const have = p.perfs.filter(f => f.title.trim()).map(f => f.title);
    const desc = clean(p.jobDesc);
    const prompt = `당신은 HR 컨설팅사 PSI컴파스의 역량모델링 컨설턴트를 돕는 어시스턴트입니다. 모든 내용은 한국어로 작성합니다.
  아래 직무가 책임지는 핵심 성과를 4~5개 정리하세요.
  
  <직무 정보>
  직무명: ${p.job.trim()}
  조직·직급: ${p.org.trim() || '-'}
  직무 개요: ${desc || '(미입력)'}
  </직무 정보>
  
  - ${desc ? '직무 개요에 적힌 주요 업무와 책임 범위에서 나오는 결과물로 성과를 정합니다. 개요의 업무를 고르게 다루고, 비슷한 업무는 하나의 성과로 묶습니다. 개요에 없는 업무를 새로 만들지 않습니다.' : '직무명으로 보아 일반적으로 이 직무가 책임지는 결과물로 성과를 정합니다.'}
  - 업무 활동이 아니라 그 활동이 만들어 내는 결과(품질·고객·재무·효율 등)로 씁니다. 예: "진단 운영" → "진단을 일정과 품질 기준에 맞게 운영해 응답률과 고객 만족을 확보한다".
  - title은 "무엇을 어떻게 달성함" 형태의 짧은 문장, detail은 측정 지표 예시(예: 응답률, 납기 준수율, 수주액)입니다. 구체적 목표치는 넣지 않습니다.
  - basis에는 직무 개요의 어느 업무에서 나온 성과인지 짧게 적습니다.${have.length ? `\n- 이미 입력된 다음 성과와 같거나 비슷한 것은 제외합니다: ${have.join(' / ')}` : ''}
  
  다음 JSON 객체 하나만 출력하세요:
  {"perfs":[{"title":"성과 문장","detail":"측정 지표 예시","basis":"연결된 업무"}]}`;
    const r = await ai('perfs', `${p.job.trim()} 핵심 성과를 정리하고 있어요`, prompt);
    if (!r) return;
    if (!Array.isArray(r.perfs)) return void toast('성과를 읽지 못했습니다. 다시 눌러 주세요.', 'err');
    p.perfs.forEach(f => f.isNew = false);
    const names = new Set(p.perfs.map(f => normName(f.title)));
    const add = r.perfs.filter(f => clean(f.title) && !names.has(normName(f.title))).map(f => ({ id: uid('pf'), title: clean(f.title), detail: clean(f.detail), evidence: clean(f.basis) ? (desc ? '직무 개요 · ' : '') + clean(f.basis) : '', isNew: true, by: 'ai', aiText: clean(f.title) }));
    p.perfs = [...p.perfs.filter(f => f.title.trim() || f.detail.trim()), ...add];
    if (!p.perfs.length) p.perfs = [{ id: uid('pf'), title: '', detail: '' }];
    S.ask = null; touch(); render();
    toast(add.length ? `핵심 성과 ${add.length}개를 채웠습니다. 직무명과 직무 개요는 바꾸지 않았습니다.` : '새로 추가할 성과를 찾지 못했습니다.', add.length ? '' : 'err');
  }
  const MAT_KINDS = { interview: '인터뷰 기록', performance: '성과 자료 (KPI·평가표·사업계획)', jobdesc: '직무기술서·업무분장' };
  function splitText(t, size) { const out = []; let buf = []; let n = 0; for (const ln of String(t).split('\n')) { if (n + ln.length > size && buf.length) { out.push(buf.join('\n')); buf = []; n = 0; } buf.push(ln.length > size ? ln.slice(0, size) : ln); n += ln.length + 1; } if (buf.length) out.push(buf.join('\n')); return out; }
  const projMaterials = () => S.materials.filter(m => m.projectId === S.p?.id);
  async function extractFromMaterial(m, redo) {
    const p = S.p; const chunks = splitText(m.text, 45000);
    const kindLabel = MAT_KINDS[m.kind] || '참고 자료';
    const target = p.job.trim() && p.fieldAi?.job !== p.job ? p.job.trim() : '';
    let cleared = !redo; const clearOld = () => { if (cleared) return; cleared = true; // 다시 추출: 이 자료에서 가져와 고치지 않은 항목은 새 결과로 바꿈 (역량과 연결된 성과는 남김)
      const linked = new Set(p.comps.flatMap(c => c.perfIds || []));
      p.perfs = p.perfs.filter(f => !(f.by === 'material' && f.from === m.name && clean(f.aiText) === clean(f.title) && !linked.has(f.id)));
      if (!p.perfs.length) p.perfs = [{ id: uid('pf'), title: '', detail: '' }];
      const tl = new Set(p.comps.flatMap(c => c.taskIds || []));
      p.tasks = (p.tasks || []).filter(t => !(t.by === 'material' && t.from === m.name && clean(t.aiText) === clean(t.text) && !tl.has(t.id)));
      const used = new Set(p.comps.flatMap(c => c.usedCases || []));
      p.caseBank = (p.caseBank || []).filter(k => !(k.from === m.name && !used.has(k.id)));
      ['org', 'jobDesc'].forEach(k => { if (p.fieldAi?.[k] != null && clean(p[k]) === clean(p.fieldAi[k])) { p[k] = ''; if (k === 'org') { p.dept = ''; p.rank = ''; } delete p.fieldAi[k]; } });
    };
    for (let i = 0; i < chunks.length; i++) {
      const have = p.perfs.filter(f => f.title.trim()).map(f => f.title);
      const prompt = `당신은 HR 컨설팅사 PSI컴파스의 역량모델링 컨설턴트를 돕는 어시스턴트입니다. 모든 내용은 한국어로 작성합니다.
  아래 <자료>는 ${kindLabel}입니다.${p.job ? ` 대상 직무: ${p.job}${p.org ? ' (' + p.org + ')' : ''}` : ''}
  ${target ? `
  <직무 초점>
  컨설턴트가 정리하려는 직무는 '${target}'입니다. ${m.scope === 'kpi' ? `이 자료는 상위 조직장(센터장 등)의 업무기술서이지만, 자료에 나오는 관리 지표·성과 목표는 모두 '${target}' 직무가 실제로 달성해야 하는 지표입니다.
  - 자료의 지표·목표는 빠짐없이 '${target}' 직무의 핵심 성과로 옮깁니다. 조직장이 "관리·점검·책임진다"고 쓴 문장도 '${target}' 담당자가 직접 해내는 결과로 바꿔 씁니다. 예: "오경보율 관리" → "장비 점검과 원인 분석으로 오경보율을 낮춘다". detail에는 자료의 지표명·목표치·기준을 그대로 적습니다.
  - 과업과 직무 개요는 그 지표를 달성하기 위해 '${target}' 담당자가 하는 일로 정리합니다. 자료에 적힌 업무 중 지표와 관련된 실무는 포함하고, 조직장 고유의 일(인력 관리, 예산 결재, 대외 보고, 조직 운영 총괄)은 제외합니다.
  - 이 자료에서는 jobFound를 true로 둡니다.` : m.scope === 'job' ? `이 자료는 '${target}' 직무에 대한 자료입니다. 자료 전체를 이 직무 기준으로 추출합니다.` : `자료에는 상위 조직(센터·본부)이나 다른 직무의 내용이 섞여 있을 수 있습니다.
  - 모든 항목을 '${target}' 직무 기준으로만 추출합니다. 조직 전체의 미션·성과, 조직장(센터장·팀장 등)의 역할, 다른 직무의 업무는 제외합니다. 다만 조직 지표 중 '${target}' 직무의 일로 달성되는 지표는 이 직무의 성과로 가져옵니다.`}
  - org는 '${target}' 직무가 속한 조직과 직급(예: "○○센터 △△팀 / 담당자급")으로, jobDesc는 '${target}' 직무가 하는 일과 책임 범위를 2~3문장으로 씁니다. 조직 소개 문장을 그대로 옮기지 않습니다.
  - 자료에서 '${target}' 직무를 찾았는지 jobFound에 true/false로, 자료에 함께 나오는 다른 직무·역할명을 otherJobs에 적습니다. 찾지 못했으면 org·jobDesc는 빈 문자열, 성과·과업·사례는 빈 배열로 둡니다.
  - 자료의 직무명 표기가 조금 달라도(예: 알람기술 / 경보기술 담당) 같은 직무로 판단되면 찾은 것으로 봅니다.
  </직무 초점>
  ` : ''}${clean(p.jobDesc) ? `
  <직무 개요 (컨설턴트 입력)>
  ${clean(p.jobDesc)}
  </직무 개요>
  핵심 성과는 이 직무 개요를 기준으로 뽑습니다. 개요에 적힌 주요 업무·책임 범위에서 나오는 결과물을 우선하고, 자료에 나오더라도 이 직무의 책임 범위를 벗어난 성과(다른 부서·상위 조직의 성과 등)는 제외합니다. 개요의 주요 업무 중 자료에서 성과 근거가 확인되는 것은 빠뜨리지 않습니다.
  ` : ''}자료에 근거한 내용만 추출하고, 자료에 없는 내용은 지어내지 않습니다.
  
  1) 직무 정보: ${target ? `'${target}' 직무의` : '자료에서 확인되는'} 직무명(job), 조직·직급(org), 직무 개요(jobDesc, 2~3문장). 확인되지 않으면 빈 문자열.
  2) 핵심 성과: 이 직무가 책임지는 결과물·KPI를 최대 6개${clean(p.jobDesc) ? '(직무 개요 기준)' : ''}. title은 "무엇을 어떻게 달성함" 형태의 짧은 성과 문장, detail은 측정 지표·목표치·기준, evidence는 자료 속 근거 한 문장${clean(p.jobDesc) ? '과 직무 개요의 어느 업무와 연결되는지' : ''}.${m.kind === 'performance' ? ' 성과 자료이므로 지표와 목표치를 빠짐없이 반영합니다.' : ''}${have.length ? `\n   이미 입력된 성과와 같거나 비슷한 것은 제외합니다: ${have.join(' / ')}` : ''}
  4) 과업: 이 직무가 수행하는 주요 과업을 최대 8개. "무엇을 하는 일"인지 드러나는 명사형 짧은 문장으로 씁니다.${(p.tasks || []).length ? ` 이미 있는 과업과 같거나 비슷한 것은 제외합니다: ${p.tasks.map(t => t.text).join(' / ')}` : ''}
  3) 행동 사례: ${m.kind === 'interview' ? '성과를 낸 구체적 행동 사례를 최대 8개 추출합니다. 상황·행동·결과로 요약하고, 사례에서 드러나는 역량 키워드를 1~3개 붙입니다.' : '자료에 구체적 행동 사례가 있으면 최대 4개 추출하고, 없으면 빈 배열로 둡니다.'} 개인 실명은 쓰지 않습니다.
  
  <자료>
  ${chunks[i]}
  </자료>
  
  다음 JSON 객체 하나만 출력하세요:
  {${target ? '"jobFound":true,"otherJobs":[],' : ''}"job":"","org":"","jobDesc":"","perfs":[{"title":"성과 문장","detail":"측정 지표·목표","evidence":"근거 한 문장"}],"cases":[{"title":"사례 제목","situation":"상황","action":"행동","result":"결과","keywords":["역량 키워드"]}],"tasks":["과업 문장"]}`;
      const r = await ai('ext', `${m.name}에서 ${m.kind === 'interview' ? '성과와 사례' : '성과'}를 찾고 있어요${chunks.length > 1 ? ` (${i + 1}/${chunks.length})` : ''}`, prompt);
      if (!r) return false;
      let filled = [];
      p.fieldAi = p.fieldAi || {};
      if (target && r.jobFound === false && m.scope !== 'kpi' && m.scope !== 'job') {
        toast(`${m.name}에서 ‘${target}’ 직무 내용을 찾지 못했어요.${(r.otherJobs || []).length ? ` 자료에 나오는 직무: ${r.otherJobs.map(clean).filter(Boolean).slice(0, 6).join(', ')}.` : ''} 직무명을 자료 표기에 맞춰 고치거나, 자료 목록에서 ‘자료와 직무의 관계’를 바꾼 뒤 다시 추출해 보세요. 이전 추출 결과는 그대로 두었습니다.`, 'err');
        continue;
      }
      clearOld();
      if (!p.job.trim() && clean(r.job)) { p.job = clean(r.job); p.fieldAi.job = p.job; filled.push('직무명'); }
      if (!p.org.trim() && clean(r.org)) { [p.dept, p.rank] = splitOrg(clean(r.org)); syncOrg(p); p.fieldAi.org = p.org; filled.push('조직·직급'); }
      if (!p.jobDesc.trim() && clean(r.jobDesc)) { p.jobDesc = clean(r.jobDesc); p.fieldAi.jobDesc = p.jobDesc; filled.push('직무 개요'); }
      p.perfs.forEach(f => f.isNew = false);
      const names = new Set(p.perfs.map(f => normName(f.title)));
      const newPerfs = (r.perfs || []).filter(f => clean(f.title) && !names.has(normName(f.title))).map(f => ({ id: uid('pf'), title: clean(f.title), detail: clean(f.detail), evidence: clean(f.evidence), from: m.name, isNew: true, by: 'material', aiText: clean(f.title) }));
      if (newPerfs.length) p.perfs = [...p.perfs.filter(f => f.title.trim()), ...newPerfs];
      p.caseBank = p.caseBank || [];
      const newCases = (r.cases || []).filter(k => clean(k.action)).map(k => ({ id: uid('k'), title: clean(k.title) || clean(k.action).slice(0, 30), situation: clean(k.situation), action: clean(k.action), result: clean(k.result), keywords: (k.keywords || []).map(clean).filter(Boolean), from: m.name }));
      p.caseBank.push(...newCases);
      p.tasks = p.tasks || []; const tHave = new Set(p.tasks.map(t => normName(t.text)));
      const newTasks = (r.tasks || []).map(clean).filter(t => t && !tHave.has(normName(t))).map(t => ({ id: uid('t'), text: t, isNew: true, by: 'material', aiText: t, from: m.name }));
      if (newTasks.length) { p.tasks = [...p.tasks.filter(t => clean(t.text)), ...newTasks]; filled.push(`과업 ${newTasks.length}개`); }
      m.extractedAt = Date.now(); Store.put('materials', { ...m }).catch(() => { });
      touch(); render();
      toast([filled.length ? filled.join('·') + ' 채움' : '', newPerfs.length ? `성과 ${newPerfs.length}개 추가` : '', newCases.length ? `행동 사례 ${newCases.length}건 추출` : ''].filter(Boolean).join(', ') + (filled.length || newPerfs.length || newCases.length ? (target ? `. ‘${target}’ 직무 기준으로 골랐고, 이미 입력한 내용은 바꾸지 않았습니다.` : '. 이미 입력한 내용은 바꾸지 않았습니다.') : '자료에서 새로 추가할 성과나 사례를 찾지 못했습니다.'));
    }
    return true;
  }
  async function aiCasesFor(c) {
    const p = S.p; const mats = projMaterials(); if (!mats.length) return;
    const chunks = []; mats.forEach(m => splitText(m.text, 900).forEach(x => chunks.push({ s: m.name, x })));
    const hits = rankChunks(chunks, [{ text: c.name, w: 4 }, { text: c.definition, w: 2 }, { text: p.job, w: 1 }], 30000, 40);
    if (!hits.length) return toast('자료에서 이 역량과 관련된 부분을 찾지 못했습니다.', 'err');
    const prompt = `당신은 HR 컨설팅사 PSI컴파스의 역량모델링 컨설턴트를 돕는 어시스턴트입니다. 한국어로 작성합니다.
  아래 <자료 발췌>는 인터뷰·성과 자료 중 '${c.name}' 역량과 관련된 부분입니다.
  역량 정의: ${c.definition || '-'}
  이 역량이 실제로 발휘된 행동 사례를 최대 3개 추출하세요. 자료에 있는 내용만 쓰고, 상황·행동·결과로 요약합니다. 행동은 무엇을 확인하고 어떻게 판단해 무엇을 했는지 구체적으로 씁니다. 개인 실명은 쓰지 않습니다. 해당 사례가 없으면 빈 배열로 둡니다.
  
  <자료 발췌>
  ${hits.map(h => h.x).join('\n…\n')}
  </자료 발췌>
  
  출력 형식:
  {"cases":[{"title":"사례 제목","situation":"","action":"","result":"","keywords":["${c.name}"]}]}`;
    const r = await ai('cases:' + c.id, `자료에서 ${c.name} 사례를 찾고 있어요`, prompt);
    if (!r) return;
    const add = (r.cases || []).filter(k => clean(k.action)).map(k => ({ id: uid('k'), title: clean(k.title) || clean(k.action).slice(0, 30), situation: clean(k.situation), action: clean(k.action), result: clean(k.result), keywords: (k.keywords || []).map(clean).filter(Boolean), compId: c.id, from: '자료 검색' }));
    p.caseBank = [...(p.caseBank || []), ...add]; touch(); render();
    toast(add.length ? `${c.name} 사례 ${add.length}건을 찾았습니다. ‘사례로 넣기’를 눌러 반영하세요.` : '이 역량이 드러난 사례를 찾지 못했습니다.', add.length ? '' : 'err');
  }
  const tKey = i => 'T' + String(i + 1).padStart(2, '0');
  const taskKeyToId = (p, k) => (p.tasks || [])[parseInt(String(k).replace(/\D/g, ''), 10) - 1]?.id;
  const taskLines = p => (p.tasks || []).filter(t => clean(t.text)).map((t, i) => `${tKey(i)}: ${t.text}`).join('\n');
  function splitOverview(desc) {
    const lines = String(desc || '').split(/\n/).map(s => s.trim()).filter(Boolean);
    const bul = lines.filter(l => /^([·•\-\*▪◦○●]|\d+[.)]|[가-하][.)])\s*/.test(l)).map(l => l.replace(/^([·•\-\*▪◦○●]|\d+[.)]|[가-하][.)])\s*/, '').trim()).filter(l => l.length > 3);
    return bul.length >= 2 ? bul : [];
  }
  async function fillTasks() {
    const p = S.p; p.tasks = p.tasks || [];
    const have = new Set(p.tasks.map(t => normName(t.text)));
    let list = splitOverview(p.jobDesc); let tBy = 'split';
    if (!list.length) { tBy = 'ai';
      if (!clean(p.jobDesc) && !p.job.trim()) { S.ask = { kind: 'nojob' }; render(); $('#f-job')?.focus(); return; }
      const r = await ai('tasks', '직무 개요를 과업 단위로 나누고 있어요', `당신은 HR 컨설팅사 PSI컴파스의 직무분석 컨설턴트를 돕는 어시스턴트입니다. 한국어로 작성합니다.
  아래 직무의 주요 과업을 4~8개로 정리하세요. 과업은 "무엇을 하는 일"인지 드러나는 명사형 짧은 문장으로 씁니다(예: "진단 전 자료 검토와 진단계획 수립"). 직무 개요에 있는 업무만 쓰고 새로 지어내지 않습니다. 비슷한 업무는 하나로 묶습니다.
  
  직무명: ${p.job || '-'}
  직무 개요: ${clean(p.jobDesc) || '(미입력: 직무명으로 보아 일반적인 과업을 정리)'}
  
  다음 JSON 객체 하나만 출력하세요:
  {"tasks":["과업 문장"]}`);
      if (!r) return;
      list = Array.isArray(r.tasks) ? r.tasks.map(clean).filter(Boolean) : [];
    }
    const add = list.filter(t => !have.has(normName(t))).map(t => ({ id: uid('t'), text: t, isNew: true, by: tBy, aiText: t }));
    p.tasks.forEach(t => t.isNew = false);
    p.tasks = [...p.tasks.filter(t => clean(t.text)), ...add];
    touch(); render();
    toast(add.length ? `과업 ${add.length}개를 정리했습니다. 이미 있는 과업은 그대로 두었습니다.` : '새로 추가할 과업이 없습니다.', add.length ? '' : 'err');
  }
  async function matchTasks() {
    const p = S.p; const tasks = (p.tasks || []).filter(t => clean(t.text));
    if (!tasks.length) return void toast('1단계에서 과업을 먼저 정리해 주세요.', 'err');
    const comps = selComps().filter(c => !(c.taskIds || []).length);
    if (!comps.length) return void toast('모든 선택 역량에 과업이 연결되어 있습니다.');
    const r = await ai('tmatch', '역량과 과업을 연결하고 있어요', `당신은 HR 컨설팅사 PSI컴파스의 역량모델링 컨설턴트를 돕는 어시스턴트입니다.
  아래 직무의 과업 목록과 역량 목록을 보고, 각 역량이 실제로 발휘되는 과업을 1~3개 연결하세요. 역량이 그 과업의 결과 품질을 좌우하는 경우에만 연결합니다.
  
  직무명: ${p.job}
  <과업>
  ${taskLines(p)}
  </과업>
  <역량>
  ${comps.map((c, i) => `C${i + 1}: ${c.name} - ${c.definition || ''}`).join('\n')}
  </역량>
  
  다음 JSON 객체 하나만 출력하세요:
  {"links":[{"comp":"C1","tasks":["T01","T02"]}]}`);
    if (!r || !Array.isArray(r.links)) { if (r) toast('연결 결과를 읽지 못했습니다.', 'err'); return; }
    let n = 0;
    r.links.forEach(l => { const c = comps[parseInt(String(l.comp).replace(/\D/g, ''), 10) - 1]; if (!c) return; const ids = (l.tasks || []).map(k => taskKeyToId(p, k)).filter(Boolean); if (ids.length) { c.taskIds = [...new Set(ids)]; n++; } });
    touch(); render(); toast(`역량 ${n}개에 연계 과업을 연결했습니다. 칩을 눌러 고칠 수 있어요.`);
  }
  const pad2 = n => String(n).padStart(2, '0');
  const cKey = c => { const i = selComps().findIndex(x => x.id === c.id); return i >= 0 ? 'C' + pad2(i + 1) : ''; };
  function skillPool() {
    const map = new Map();
    selComps().forEach(c => (c.skills || []).filter(s => s.selected && clean(s.name)).forEach(s => {
      const k = normName(s.name); let e = map.get(k);
      if (!e) { e = { key: k, name: clean(s.name), type: s.type, desc: s.desc || '', items: [], comps: [] }; map.set(k, e); }
      e.items.push(s); if (!e.comps.includes(c)) e.comps.push(c); if (!e.desc && s.desc) e.desc = s.desc;
    }));
    return [...map.values()].map((e, i) => ({ ...e, no: 'S' + pad2(i + 1) }));
  }
  const livePerfs = () => (S.p.perfs || []).filter(f => clean(f.title));
  async function reviewPS() {
    const p = S.p; const perfs = livePerfs(); const pool = skillPool(); const comps = selComps();
    if (!pool.length) return toast('채택한 스킬이 없습니다.', 'err');
    const r = await ai('psrev', '성과-역량-스킬 연결의 정합성을 점검하고 있어요', `당신은 HR 컨설팅사 PSI컴파스의 역량·스킬 모델링 컨설턴트를 돕는 어시스턴트입니다. 한국어로 답합니다.
  아래 직무의 성과-역량-스킬 연결을 점검해 성과-스킬 매트릭스의 정합성을 맞추세요.
  - 스킬마다 그 스킬이 '직접' 기여하는 성과만 고릅니다. 역량을 거쳐 막연히 이어지는 성과는 빼고, 그 스킬 없이는 성과의 품질·속도·결과가 실제로 달라지는 경우만 남깁니다.
  - 스킬이 직접 기여하는 성과인데 그 스킬이 속한 역량이 그 성과와 연결돼 있지 않으면 link-comp 제안을 냅니다.
  - 어떤 성과를 받치는 스킬이 없거나 부족하면 그 성과에 연결된 역량에 붙일 스킬을 add-skill로 제안합니다. 스킬명은 명사형으로 짧게 씁니다.
  - 연결이 지나치게 넓거나(모든 성과에 연결) 중복되는 스킬은 note로 지적합니다.
  
  <성과>
  ${perfs.map(f => `${perfKey(p, f.id)}: ${f.title}${f.detail ? ' (지표: ' + f.detail + ')' : ''}`).join('\n')}
  </성과>
  <역량>
  ${comps.map(c => `${cKey(c)}: ${c.name} - ${c.definition || ''} [연결 성과: ${(c.perfIds || []).map(id => perfKey(p, id)).join(', ') || '없음'}]`).join('\n')}
  </역량>
  <스킬>
  ${pool.map(s => `${s.no}: ${s.name} (${s.type}) - ${s.desc || ''} [소속 역량: ${s.comps.map(cKey).join(', ')}]`).join('\n')}
  </스킬>
  
  다음 JSON 객체 하나만 출력하세요:
  {"skills":[{"skill":"S01","perfs":["P1"],"reason":"한 문장"}],"suggestions":[{"type":"add-skill","comp":"C01","perf":"P1","skill":"스킬명","skillType":"기술","desc":"설명 한 문장","reason":"한 문장"},{"type":"link-comp","comp":"C01","perf":"P2","reason":"한 문장"},{"type":"note","reason":"한 문장"}],"summary":"전체 정합성 한두 문장"}`);
    if (!r) return;
    const byNo = new Map(pool.map(s => [s.no, s]));
    p.psMap = p.psMap || {}; p.psMapAi = p.psMapAi || {}; p.psReason = p.psReason || {};
    (r.skills || []).forEach(x => { const s = byNo.get(String(x.skill).trim()); if (!s) return; const ids = (x.perfs || []).map(k => keyToId(p, k)).filter(Boolean); p.psMap[s.key] = ids; p.psMapAi[s.key] = [...ids]; p.psReason[s.key] = clean(x.reason); });
    const compOf = k => comps[parseInt(String(k).replace(/\D/g, ''), 10) - 1];
    p.psSug = (r.suggestions || []).map(x => ({ id: uid('g'), type: x.type, compId: compOf(x.comp)?.id || '', perfId: keyToId(p, x.perf) || '', skill: clean(x.skill), skillType: ['지식', '기술', '도구·방법'].includes(x.skillType) ? x.skillType : '기술', desc: clean(x.desc), reason: clean(x.reason), status: 'open' }))
      .filter(x => x.type === 'note' ? x.reason : x.type === 'link-comp' ? x.compId && x.perfId : x.type === 'add-skill' ? x.compId && x.skill : false);
    p.psSummary = clean(r.summary); p.psAt = Date.now(); touch(); render();
    toast('정합성 점검을 마쳤습니다. 매트릭스와 제안을 확인해 주세요.');
  }
  const TRAITS = [
    { k: 'rel', l: '관계·협업', q: '누구와 어떻게 연결하고 조율하는가', d: '사람·부서의 이해와 행동을 연결하고 조율하는 성격' },
    { k: 'plan', l: '기획·설계', q: '어떤 방향과 방법·구조를 만드는가', d: '방향과 목표를 정하고 방법·구조를 만드는 성격' },
    { k: 'exec', l: '실행·운영', q: '어떻게 실행하고 안정적으로 유지하는가', d: '정해진 목표와 기준에 따라 실행하고 안정적으로 운영하는 성격' },
    { k: 'anal', l: '분석·해결', q: '무엇을 파악하고 어떤 대안을 판단하는가', d: '상황을 분석하고 원인·대안을 판단하는 성격' },
  ];
  const hasTraits = c => c.traits && TRAITS.some(t => Number(c.traits[t.k]) > 0);
  const traitIndOf = c => c.scale === 'BOS' ? (c.bos?.items || []).map(x => x.text).slice(0, 5).join(' / ') : (c.bars?.levels || []).map(l => l.anchor).filter(Boolean).join(' / ');
  const traitSig = c => [normName(c.name), clean(c.definition), clean(traitIndOf(c))].join('|');
  const traitEdited = c => c.traitAi && TRAITS.some(t => c.traitAi[t.k] !== c.traits?.[t.k]);
  const traitStale = c => !hasTraits(c) || (c.traitSig && c.traitSig !== traitSig(c) && !traitEdited(c));
  async function classifyComps(mode = 'changed') {
    const p = S.p; const all = selComps(); if (!all.length) return toast('선택한 역량이 없습니다.', 'err');
    const comps = mode === 'all' ? all.filter(c => !traitEdited(c)) : all.filter(traitStale);
    if (!comps.length) return toast(mode === 'all' ? '다시 판단할 역량이 없습니다. 직접 고친 점수는 그대로 둡니다.' : '새로 추가되거나 내용이 바뀐 역량이 없어 지금 판단을 그대로 둡니다.');
    const ref = all.filter(c => hasTraits(c) && !comps.includes(c));
    const indOf = traitIndOf;
    const r = await ai('traits', '역량의 성격을 네 기준으로 판단하고 있어요', `당신은 HR 컨설팅사 PSI컴파스의 역량모델링 컨설턴트를 돕는 어시스턴트입니다. 한국어로 답합니다.
  아래 역량마다 네 가지 성격이 얼마나 강하게 나타나는지 0~3점으로 판단하세요. 네 성격은 서로 반대가 아니라 독립적인 기준입니다.
  ${TRAITS.map(t => `- ${t.l}: ${t.d} (질문: ${t.q})`).join('\n')}
  
  판단 원칙:
  - 역량명보다 정의와 행동지표에 드러난 행동을 보고 판단합니다. 3=이 성격이 역량의 본질, 2=뚜렷하게 함께 나타남, 1=일부 나타남, 0=거의 없음.
  - 모든 역량이 어느 정도 실행을 포함하므로, 실행·운영은 '정해진 기준에 따라 실행하고 안정적으로 유지하는 것'이 본질일 때만 높게 줍니다.
  - 역량이 여러 역량을 묶은 업무 단위(예: '프로젝트 추진')에 가까워 독립적으로 정의·평가·육성하기 어렵다면 split에 나눌 역량명 2~5개를 제안합니다(예: 일정 관리, 운영기획, 이해관계자 파악 및 관리, 협업체계 구축). 성격이 두 가지 섞여 있다는 이유만으로는 나누지 않습니다. 예: '협업체계 구축'은 설계와 협업이 함께 있어야 성과가 완성되므로 하나로 둡니다.
  
  <직무>${p.job || '-'}</직무>
  채점 기준(일관성을 위해 반드시 이 기준으로만 판단):
  - 3점: 역량 정의의 핵심 동사·목적이 이 성격이다(정의에서 이 성격을 빼면 역량이 성립하지 않음).
  - 2점: 정의나 행동지표에 이 성격의 행동이 명시적으로 들어 있다.
  - 1점: 수행 과정에서 부수적으로 필요하지만 정의·지표에 직접 쓰여 있지 않다.
  - 0점: 관련 행동이 없다.
  - 한 역량에서 3점은 최대 1개, 2점은 최대 2개만 줍니다. 같은 입력이면 언제 판단해도 같은 점수가 나오도록 정의·행동지표에 쓰인 문구만 근거로 삼고, why에 3점·2점을 준 근거 문구를 인용합니다.
  ${ref.length ? `
  <이미 판단한 역량 (점수 기준을 맞추기 위한 참고, 다시 판단하지 않음)>
  ${ref.map(c => `${cKey(c)}: ${c.name} → ${TRAITS.map(t => `${t.l} ${c.traits[t.k]}`).join(', ')}`).join('\n')}
  </이미 판단한 역량>
  ` : ''}
  <역량>
  ${comps.map(c => `${cKey(c) || c.name}: ${c.name} - ${c.definition || ''}${indOf(c) ? `\n  행동지표: ${indOf(c).slice(0, 600)}` : ''}${hasTraits(c) ? `\n  이전 판단: ${TRAITS.map(t => `${t.l} ${c.traits[t.k]}`).join(', ')} (정의·행동지표에서 근거가 달라진 경우에만 바꿉니다)` : ''}`).join('\n')}
  </역량>
  
  다음 JSON 객체 하나만 출력하세요:
  {"comps":[{"comp":"${cKey(comps[0]) || comps[0].name}","rel":0,"plan":0,"exec":0,"anal":0,"why":"판단 근거 한 문장","split":[]}]}`);
    if (!r || !Array.isArray(r.comps)) return;
    r.comps.forEach(x => {
      const key = String(x.comp || '').trim(); const c = comps.find(y => cKey(y) === key || normName(y.name) === normName(key)); if (!c) return;
      const t = {}; TRAITS.forEach(d => { t[d.k] = Math.max(0, Math.min(3, Math.round(Number(x[d.k]) || 0))); });
      c.traits = t; c.traitAi = { ...t }; c.traitWhy = clean(x.why); c.traitSig = traitSig(c);
      c.splitSug = Array.isArray(x.split) ? x.split.map(clean).filter(Boolean).slice(0, 5) : [];
    });
    touch(); render();
    const n = comps.filter(c => (c.splitSug || []).length).length;
    toast(n ? `성격을 판단했습니다. 업무 단위에 가까워 나누기를 권하는 역량이 ${n}개 있어요.` : '역량의 성격을 판단했습니다. 점수를 눌러 직접 고칠 수 있어요.');
  }
  const LEG_ACT = { keep: '기존 역량 그대로', revise: '기존 역량 수정', merge: '기존 역량 통합', split: '기존 역량 분리' };
  async function adaptLegacy() {
    const p = S.p; const text = clean(p.legacy?.text);
    if (!text) return void toast('기존 역량 자료를 올리거나 붙여 넣어 주세요.', 'err');
    if (!p.job.trim() || !p.perfs.some(f => f.title.trim())) { S.ask = { kind: 'noinput' }; render(); return; }
    const src = text.length > 40000 ? rankChunks(splitText(text, 900).map(x => ({ s: '기존', x })), [{ text: p.job, w: 3 }, { text: p.jobDesc, w: 1.5 }, { text: p.perfs.map(f => f.title + ' ' + f.detail).join(' '), w: 2 }], 40000, 60).map(h => h.x).join('\n…\n') : text;
    const r = await ai('legacy', '기존 역량을 이 직무의 성과에 맞춰 다듬고 있어요', `${RULES}
  
  <직무 정보>
  직무명: ${p.job}
  조직·직급: ${p.org || '-'}
  직무 개요: ${p.jobDesc || '-'}
  핵심 성과:
  ${perfLines(p)}${taskLines(p) ? `
  과업:
  ${taskLines(p)}` : ''}
  </직무 정보>
  
  <기존 역량 자료>
  ${src}
  </기존 역량 자료>
  
  <과제>
  고객사가 이미 쓰고 있는 역량(기존 역량 자료)을 출발점으로, 이 직무의 핵심 성과에 맞는 역량 목록을 만드세요.
  - 먼저 기존 자료의 역량을 하나씩 보고 이 직무에서 어떻게 할지 action을 정합니다.
    · keep: 이름과 정의를 그대로 써도 이 직무의 성과와 잘 맞는 경우
    · revise: 쓸 수 있지만 이 직무의 대상·상황·성과에 맞게 이름이나 정의를 고쳐야 하는 경우. 고객사 용어와 표현 방식은 최대한 살립니다.
    · merge: 기존 역량 여러 개가 이 직무에서는 하나로 보는 게 맞는 경우(from에 원래 이름들)
    · split: 기존 역량 하나가 이 직무에서는 따로 평가·육성해야 할 둘 이상으로 나뉘는 경우(같은 from으로 여러 항목)
    · drop: 이 직무의 성과와 연결이 약해 제외를 권하는 경우(dropped에 넣음)
  - 정의는 관찰 가능한 행동 1문장으로 씁니다. change에는 무엇을 왜 바꿨는지 한 문장으로 적습니다(keep이면 빈 문자열).
  - 각 역량이 기여하는 성과를 P번호로 1~3개 연결하고, 성과 달성에 직접 영향이 큰 역량은 priority "핵심", 나머지는 "권장"입니다.${taskLines(p) ? '\n- 각 역량이 발휘되는 과업을 T번호로 1~3개 연결합니다.' : ''}
  - 기존 역량으로 받치지 못하는 핵심 성과가 있으면 gaps에 성과 번호와 필요한 역량 방향을 적습니다. gaps에 새 역량을 만들어 넣지는 않습니다.
  </과제>
  
  다음 JSON 객체 하나만 출력하세요:
  {"competencies":[{"action":"revise","from":["기존 역량명"],"fromDef":"기존 정의 원문","name":"역량명","definition":"정의 1문장","change":"바꾼 내용","why":"이 직무 성과에 필요한 이유","perfs":["P1"],${taskLines(p) ? '"tasks":["T01"],' : ''}"priority":"핵심"}],"dropped":[{"name":"기존 역량명","definition":"기존 정의","reason":"제외 이유"}],"gaps":[{"perf":"P3","need":"필요한 역량 방향"}]}`);
    if (!r || !Array.isArray(r.competencies)) { if (r) toast('결과를 읽지 못했습니다. 다시 시도해 주세요.', 'err'); return; }
    const have = new Set(p.comps.map(c => normName(c.name))); let n = 0;
    r.competencies.filter(x => clean(x.name) && !have.has(normName(x.name))).forEach(x => {
      const act = LEG_ACT[x.action] ? x.action : 'revise'; have.add(normName(x.name)); n++;
      p.comps.push({ id: uid('c'), name: clean(x.name), definition: clean(x.definition), why: clean(x.why),
        perfIds: (x.perfs || []).map(k => keyToId(p, k)).filter(Boolean), taskIds: [...new Set((x.tasks || []).map(k => taskKeyToId(p, k)).filter(Boolean))],
        priority: x.priority === '핵심' ? '핵심' : '권장', origin: 'source', sourceTitle: '', selected: act === 'keep' || act === 'revise' || act === 'merge' || act === 'split',
        by: 'legacy', basis: 'legacy', aiName: clean(x.name), aiDef: clean(x.definition),
        legacy: { action: act, from: (x.from || []).map(clean).filter(Boolean), fromDef: clean(x.fromDef), change: clean(x.change) },
        cases: [], scale: 'BARS', bos: null, bars: null, links: {}, skills: [], isNew: true });
    });
    p.legacyDrop = (r.dropped || []).filter(x => clean(x.name)).map(x => ({ id: uid('d'), name: clean(x.name), definition: clean(x.definition), reason: clean(x.reason) }));
    p.legacyGaps = (r.gaps || []).map(g => ({ perfId: keyToId(p, g.perf), need: clean(g.need) })).filter(g => g.perfId && g.need);
    p.legacyAt = Date.now(); S.legacyOpen = false; S.step = stepNo(p, 'comps'); p.step = Math.max(p.step, S.step); touch(); render();
    toast(`기존 역량을 바탕으로 ${n}개를 정리했습니다.${p.legacyDrop.length ? ` 제외 권장 ${p.legacyDrop.length}개,` : ''}${p.legacyGaps.length ? ` 기존 역량으로 비는 성과 ${p.legacyGaps.length}개가 있어요.` : ''}`);
  }
  const CASE_T = { good: { l: '잘한 사례', ph: '이 역량을 잘 발휘해 좋은 결과로 이어진 사례를 적어 주세요.\n상황: 어떤 과제나 문제였나요?\n행동: 구체적으로 무엇을 확인하고, 어떻게 판단해, 무엇을 했나요?\n결과: 어떤 성과로 이어졌나요?' },
    poor: { l: '부족한 사례', ph: '이 역량을 제대로 발휘하지 못해 문제가 된 사례를 적어 주세요.\n상황: 어떤 과제나 문제였나요?\n행동: 무엇을 놓치거나 잘못 판단했나요?\n결과: 어떤 문제가 생겼나요?' } };
  function ensureCases(c) {
    if (!Array.isArray(c.cases)) c.cases = clean(c.case) ? [{ id: uid('k'), type: 'good', text: c.case, by: 'user' }] : [];
    return c.cases;
  }
  const usableCases = c => ensureCases(c).filter(k => clean(k.text) && !(k.check && k.check.text === k.text && k.check.relevant === false && !k.keep));
  function caseBlock(c) {
    const ks = usableCases(c);
    if (!ks.length) return '(사례 미입력. 소스와 직무 정보만으로 작성합니다.)';
    return ks.map((k, i) => `K${i + 1} [${CASE_T[k.type]?.l || '잘한 사례'}]\n${clean(k.text)}`).join('\n\n');
  }
  function otherComps(c) { return selComps().filter(x => x.id !== c.id).map(x => `- ${x.name}: ${x.definition || ''}`).join('\n') || '(없음)'; }
  function applyCaseCheck(c, arr, list) {
    if (!Array.isArray(arr)) return;
    arr.forEach(x => {
      const k = list[parseInt(String(x.case).replace(/\D/g, ''), 10) - 1]; if (!k) return;
      k.check = { relevant: x.relevant !== false, better: clean(x.better), reason: clean(x.reason), text: k.text, at: Date.now() };
      if (k.check.relevant) k.keep = false;
    });
  }
  async function checkCases(c) {
    const list = ensureCases(c).filter(k => clean(k.text));
    if (!list.length) return void toast('확인할 사례가 없습니다.', 'err');
    const r = await ai('cchk:' + c.id, '사례가 이 역량과 맞는지 확인하고 있어요', `당신은 HR 컨설팅사 PSI컴파스의 역량모델링 컨설턴트를 돕는 어시스턴트입니다. 한국어로 답합니다.
  아래 사례들이 '${c.name}' 역량을 판단하는 근거로 적절한지 확인하세요. 잘한 사례는 이 역량을 잘 발휘한 장면인지, 부족한 사례는 이 역량이 부족해 문제가 된 장면인지 봅니다.
  관련이 약하면 더 맞는 역량을 better에 적습니다. 아래 '다른 선택 역량' 중 맞는 것이 있으면 그 이름을 그대로 쓰고, 없으면 새 역량명을 짧게 제안합니다.
  
  <역량>
  ${compBlock(S.p, c)}
  </역량>
  <다른 선택 역량>
  ${otherComps(c)}
  </다른 선택 역량>
  <사례>
  ${list.map((k, i) => `K${i + 1} [${CASE_T[k.type]?.l}]\n${clean(k.text)}`).join('\n\n')}
  </사례>
  
  다음 JSON 객체 하나만 출력하세요:
  {"caseCheck":[{"case":"K1","relevant":true,"better":"","reason":"판단 근거 한 문장"}]}`);
    if (!r) return;
    applyCaseCheck(c, r.caseCheck, list); touch(); render();
    const bad = list.filter(k => k.check && k.check.relevant === false).length;
    toast(bad ? `사례 ${bad}건이 이 역량과 관련이 약해 보입니다. 사례 카드에서 처리 방법을 골라 주세요.` : '모든 사례가 이 역량과 관련 있습니다.', bad ? 'err' : '');
  }
  async function fillLevelKeys(c) {
    const lv = c.bars?.levels || []; if (!lv.some(l => clean(l.anchor))) return;
    const r = await ai('lkey:' + c.id, '수준을 구분하는 키워드를 정리하고 있어요', `당신은 HR 컨설팅사 PSI컴파스의 역량모델링 컨설턴트를 돕는 어시스턴트입니다. 한국어로 답합니다.
  아래 BARS 앵커를 보고, 각 수준이 다른 수준과 구분되는 기준을 6~14자 키워드로 정리하세요. 주평가축에서 그 수준의 판단·수행 방식이 드러나야 하고, '매우·더욱' 같은 정도 표현이나 연차·직급은 쓰지 않습니다. 앵커 문장은 바꾸지 않습니다.
  
  역량: ${c.name}
  주평가축: ${c.bars.mainAxis || '-'}
  ${lv.map(l => `${l.score} (${l.label}): ${l.anchor}`).join('\n')}
  
  다음 JSON 객체 하나만 출력하세요:
  {"keys":[{"score":${lv[0].score},"key":"키워드"}]}`);
    if (!r || !Array.isArray(r.keys)) return;
    r.keys.forEach(x => { const l = lv.find(y => y.score === Number(x.score)); if (l && clean(x.key)) { l.key = clean(x.key); l.aiKey = l.key; } });
    touch(); render();
  }
  function addImportedComp(p, x) {
    const name = clean(x.name); if (!name) return null;
    const have = new Set(p.comps.map(c => normName(c.name)));
    const base = { id: uid('c'), name: have.has(normName(name)) ? name + ' (추가)' : name, definition: clean(x.definition), why: '', perfIds: [], priority: '권장', origin: 'user', sourceTitle: '', selected: true, cases: [], links: {}, skills: [], imported: true };
    if (x.scale === 'BARS' && Array.isArray(x.levels) && x.levels.some(l => clean(l.anchor))) {
      const lv = x.levels.filter(l => clean(l.anchor) || (l.examples || []).length).map(l => ({ score: Number(l.score) || 0, label: clean(l.label), anchor: clean(l.anchor), origin: 'user', src: '', examples: (l.examples || []).map(e => ({ id: uid('e'), text: clean(e), origin: 'user', src: '' })).filter(e => e.text) })).sort((a, b) => b.score - a.score);
      const n = lv.length; const scheme = n === 3 ? '3' : n === 5 ? '5' : 'n' + n;
      if (scheme === '3') lv.forEach((l, i) => { l.score = 3 - i; if (!l.label) l.label = LEVELS['3'][i].label; });
      if (scheme === '5') lv.forEach((l, i) => { l.score = 5 - i; if (!l.label) l.label = LEVELS['5'][i].label; });
      if (scheme[0] === 'n') lv.forEach((l, i) => { l.score = n - i; });
      const c = { ...base, scale: 'BARS', levels: scheme, bos: null, bars: { scheme, type: '', mainAxis: '', subAxes: [], levels: lv, caseFit: null, check: '', noCase: true } };
      p.comps.push(c); return c;
    }
    const items = (x.items || []).map(t => clean(t)).filter(Boolean);
    if (!items.length) return null;
    const c = { ...base, scale: 'BOS', bos: { items: items.map(t => ({ id: uid('i'), text: t, origin: 'user', src: '' })), note: '', noCase: true }, bars: null };
    p.comps.push(c); return c;
  }
  const CRITERIA = {
    BOS: [
      ['B1', '관찰 가능성', '성격·태도·의도가 아니라 평가자가 관찰할 수 있는 행동인가'],
      ['B2', '단일 행동', '한 문장에 행동 하나만 담았는가 (두 행동을 ‘및·그리고’로 묶지 않음)'],
      ['B3', '빈도 응답 적합성', '‘거의 하지 않음~항상 함’으로 답할 수 있고, 문장 안에 빈도 표현이 없는가'],
      ['B4', '구체성', '상황·대상·행동이 드러나고, ‘적극적으로·효과적으로’ 같은 추상어에 기대지 않는가'],
      ['B5', '역량 정합성', '역량 정의와 맞고 다른 역량의 행동과 겹치지 않는가'],
      ['B6', '기회 공정성', '직급·권한·업무 범위와 관계없이 누구나 보일 수 있는 행동인가'],
      ['B7', '중복·구성', '지표끼리 겹치지 않고 역량의 핵심 행동을 고르게 다루는가 (보통 6~8개)'],
      ['B8', '문체', '바람직한 행동을 긍정형 “~함”으로 썼는가'],
    ],
    BARS: [
      ['R1', '질적 단계', '수준 차이가 빈도·정도·적극성이 아니라 판단과 수행 방식의 질적 차이인가'],
      ['R2', '평가축 일관성', '모든 수준이 같은 주평가축 위에서 구분되는가'],
      ['R3', '직급·규모 중립', '연차·직급·권한·사업 규모·업무량으로 수준을 나누지 않았는가'],
      ['R4', '저점 현실성', '낮은 수준이 무행동이 아니라 핵심요소가 빠진 현실적 행동인가'],
      ['R5', '관찰 가능성', '성격·태도가 아니라 관찰 가능한 행동과 결과로 썼는가'],
      ['R6', '고수준 본질성', '최고 수준이 다른 역량(전략·혁신 등)으로 넘어가지 않고 이 역량의 본질을 고도화했는가'],
      ['R7', '사전·사후 축 회피', '선제 대응 여부를 점수축으로 쓰지 않았는가'],
      ['R8', '수준 판별성', '인접 수준과 구분되어 평가자가 하나를 고를 수 있는가'],
    ],
  };
  const RX = {
    trait: /(태도|자세|마음가짐|마음|의지|열정|성격|성향|마인드|생각한다|느낀다|노력한다|인식한다)/,
    rank: /(전사적|전사 |조직 차원|조직 전체|부서 전체|팀을 이끈|팀원을 이끈|대규모|최종 의사결정|최종 결정|경영진|임원|연차|직급)/,
    freq: /(항상|자주|늘 |때때로|가끔|매번|수시로)/,
    vague: /(적극적으로|능동적으로|효과적으로|효율적으로|원활하게|원활히|충분히|탁월하게|뛰어나게|성공적으로|잘 )/,
    degree: /(매우|더욱|보다 |다소|상당히|훨씬)/,
    proactive: /(선제적으로|사전에|미리 |선제 )/,
    double: /(\s및\s|그리고|하고\s|하며\s|하거나\s)/,
    neg: /(않는다|못한다|없다|않음|못함|없음)\.?\s*$/,
    end: { test: t => { const m = String(t).replace(/[\s.。)\]]+$/, ''); const ch = m.charCodeAt(m.length - 1) - 0xAC00; return ch >= 0 && ch < 11172 && ch % 28 === 16; } },
  };
  function sim(a, b) { const A = new Set(grams(a)), B = new Set(grams(b)); if (!A.size || !B.size) return 0; let i = 0; for (const g of A) if (B.has(g)) i++; return i / (A.size + B.size - i); }
  function lintComp(c) {
    const items = {}, overall = [];
    const add = (k, code, msg) => (items[k] = items[k] || []).push({ code, msg });
    if (c.scale === 'BOS') {
      const list = c.bos?.items || [];
      list.forEach((x, i) => {
        const t = (x.text || '').trim(); const k = x.id;
        if (!t) return add(k, 'B4', '문장이 비어 있습니다');
        if (RX.trait.test(t)) add(k, 'B1', '태도·의도 표현이 있어 관찰이 어려울 수 있습니다');
        if (RX.double.test(t)) add(k, 'B2', '두 가지 행동이 한 문장에 묶였을 수 있습니다');
        if (RX.freq.test(t)) add(k, 'B3', '빈도 표현이 있어 빈도 척도와 겹칩니다');
        if (RX.vague.test(t) || RX.degree.test(t)) add(k, 'B4', '추상적이거나 정도를 나타내는 표현이 있습니다');
        if (t.length > 90) add(k, 'B4', '문장이 깁니다 (90자 초과)');
        if (RX.rank.test(t)) add(k, 'B6', '직급·권한·규모에 따라 보일 기회가 달라지는 표현이 있습니다');
        if (RX.neg.test(t)) add(k, 'B8', '부정문입니다. 바람직한 행동을 긍정형으로 쓰세요');
        else if (!RX.end.test(t)) add(k, 'B8', '“~함”으로 끝나지 않습니다');
        for (let j = 0; j < i; j++) if (sim(t, list[j].text) > 0.55) { add(k, 'B7', `${j + 1}번 지표와 내용이 많이 겹칩니다`); break; }
      });
      if (list.length && (list.length < 5 || list.length > 10)) overall.push({ code: 'B7', msg: `지표가 ${list.length}개입니다. 보통 6~8개가 적당합니다` });
    } else {
      const lv = c.bars?.levels || []; const low = lv.length ? Math.min(...lv.map(l => l.score)) : 0;
      lv.forEach((l, i) => {
        const t = (l.anchor || '').trim(); const k = 'L' + l.score;
        if (!t) return add(k, 'R8', '앵커가 비어 있습니다');
        if (RX.trait.test(t)) add(k, 'R5', '태도·의도 표현이 있어 관찰이 어려울 수 있습니다');
        if (RX.rank.test(t)) add(k, 'R3', '직급·권한·규모로 수준을 나누는 표현이 있습니다');
        if (RX.freq.test(t) || RX.degree.test(t) || /(적극적으로|능동적으로|지속적으로)/.test(t)) add(k, 'R1', '빈도·정도·적극성 표현으로 수준을 구분하고 있을 수 있습니다');
        if (RX.proactive.test(t)) add(k, 'R7', '선제·사전 대응 여부를 수준 기준으로 쓰고 있을 수 있습니다');
        if (l.score === low && /(하지 않는다|못한다|않는다|없다)/.test(t)) add(k, 'R4', '최저 수준이 무행동으로 기술되었습니다');
        if (i > 0 && sim(t, lv[i - 1].anchor || '') > 0.5) add(k, 'R1', `위 수준(${lv[i - 1].label || lv[i - 1].score})과 문장이 거의 같아 정도 차이로만 구분될 수 있습니다`);
        if (t.length > 160) add(k, 'R8', '앵커가 깁니다 (160자 초과)');
      });
      if (lv.length && !c.bars?.mainAxis && !c.review?.axis?.mainAxis) overall.push({ code: 'R2', msg: '주평가축이 정해지지 않았습니다. AI 검수에서 평가축을 함께 판단합니다' });
    }
    return { items, overall };
  }
  async function aiReview(c, quiet, opt = {}) {
    const p = S.p; const crit = CRITERIA[c.scale];
    const keys = []; let list = '';
    if (c.scale === 'BOS') c.bos.items.forEach((x, i) => { const k = 'I' + (i + 1); keys.push([k, x.id, x.text]); list += `${k}: ${x.text}\n`; });
    else c.bars.levels.forEach(l => {
      const k = 'L' + l.score; keys.push([k, k, l.anchor]); list += `${k} (${l.label || l.score + '수준'}): ${l.anchor}\n`;
      (l.examples || []).forEach((e, j) => { const ek = `L${l.score}E${j + 1}`; keys.push([ek, e.id, e.text]); list += `${ek} (${l.label || l.score + '수준'} 보조 예시): ${e.text}\n`; });
    });
    const lint = lintComp(c);
    const lintTxt = keys.map(([k, id]) => (lint.items[id] || []).map(x => `${k} ${x.code}: ${x.msg}`).join('\n')).filter(Boolean).join('\n') + (lint.overall.length ? '\n전체: ' + lint.overall.map(x => x.msg).join(' / ') : '');
    const src = await buildSources(p, indParts(p, c), { pool: false });
    const isB = c.scale === 'BARS';
    const prompt = `${RULES}
  
  <소스>
  ${src.text}
  </소스>
  
  <역량>
  ${compBlock(p, c)}
  </역량>
  
  <검수 대상: ${isB ? `BARS ${c.bars.levels.length}수준 행동앵커` : 'BOS 행동지표'}>
  ${list}</검수 대상>
  ${isB && (c.bars.type || c.bars.mainAxis) ? `현재 작동 유형: ${c.bars.type || '-'}, 주평가축: ${c.bars.mainAxis || '-'}\n` : ''}
  <검수 기준>
  ${crit.map(([k, n, d]) => `${k} ${n}: ${d}`).join('\n')}${clean(p.reviewExtra) ? `\n추가 기준(이 프로젝트): ${clean(p.reviewExtra)}` : ''}
  </검수 기준>
  
  <자동 점검 결과 (단어 패턴만 본 참고용)>
  ${lintTxt || '특이사항 없음'}
  </자동 점검 결과>
  
  <과제>
  각 항목을 검수 기준과 [작성 원칙]에 따라 점검하세요. 자동 점검은 단어만 본 결과이므로 실제 문제인지 판단해 받아들이거나 기각합니다.
  - status: "ok"(통과), "warn"(다듬기 권장), "fail"(기준 위반, 수정 필요).
  - issues: 해당 기준 코드 배열. 통과면 빈 배열.
  - comment: 무엇이 문제인지 한 문장. 통과면 잘된 점을 짧게.
  - suggestion: warn·fail일 때만 고친 문장. 원래 의도·수준·문체를 유지하면서 기준을 충족하도록 최소한으로 고칩니다. 통과면 빈 문자열.
  ${isB ? '- 수준 사이의 관계(R1, R2, R8)는 인접 수준과 비교해 판단합니다. 이 역량의 작동 유형과 주평가축을 판단해 axis에 적습니다.\n' : ''}- comment·suggestion·overall 문장에는 L1, L2, R3, I4 같은 내부 코드를 쓰지 말고 '2점 수준', '3번 문항', 기준 이름으로 풀어 쓴다.
  - overall: 전체 구성(항목 수, 중복, 빠진 핵심 행동${isB ? ', 수준 간 일관성' : ''})에 대한 판단 1~2문장.
  </과제>
  
  출력 형식:
  {"items":[{"key":"${keys[0]?.[0] || 'I1'}","status":"warn","issues":["${crit[1][0]}"],"comment":"한 문장","suggestion":"고친 문장"}],"overall":{"status":"warn","issues":[],"comment":"1~2문장"}${isB ? ',"axis":{"type":"분석형","mainAxis":"주평가축 이름"}' : ''}}`;
    const r = await ai('rev:' + c.id, `${c.name} 지표를 ${c.scale} 기준으로 검수하고 있어요`, prompt, opt);
    if (!r || !Array.isArray(r.items)) { if (r) toast(`${c.name}: 검수 결과를 읽지 못했습니다. 다시 시도해 주세요.`, 'err'); return false; }
    const codes = crit.map(x => x[0]);
    const items = {};
    for (const [k, id, text] of keys) {
      const x = r.items.find(y => String(y.key) === k); if (!x) continue;
      const st = ['ok', 'warn', 'fail'].includes(x.status) ? x.status : 'warn';
      items[id] = { status: st, issues: (x.issues || []).filter(cd => codes.includes(cd)), comment: clean(x.comment), suggestion: st === 'ok' ? '' : clean(x.suggestion), text };
    }
    c.review = {
      scale: c.scale, at: Date.now(), items,
      overall: { status: ['ok', 'warn', 'fail'].includes(r.overall?.status) ? r.overall.status : 'warn', issues: (r.overall?.issues || []).filter(cd => codes.includes(cd)), comment: clean(r.overall?.comment) },
      axis: isB && r.axis ? { type: clean(r.axis.type), mainAxis: clean(r.axis.mainAxis) } : null,
    };
    if (S.cur === c.id) S.sub4 = 3;
    touch(); if (!quiet) render(); return true;
  }
  async function aiImport() {
    const p = S.p; const raw = clean(p.importText);
    if (!raw) { S.ask = { kind: 'noimport' }; render(); return; }
    if (raw.length > 60000) return void toast('한 번에 6만 자까지 정리할 수 있습니다. 역량 10~15개씩 나눠 붙여 넣어 주세요.', 'err');
    const hint = p.importHint === 'BOS' ? '이번 자료는 모두 BOS 형식입니다.' : p.importHint === 'BARS' ? '이번 자료는 모두 BARS 형식입니다.' : '';
    const prompt = `당신은 HR 컨설팅사 PSI컴파스의 컨설턴트를 돕는 어시스턴트입니다.
  아래 <자료>는 컨설턴트가 붙여 넣은 기존 역량 행동지표입니다. 내용을 바꾸지 말고 역량별 구조로만 정리하세요.
  - 지표 문장은 원문 그대로 옮깁니다. 맞춤법이나 표현을 고치지 않습니다.
  - 역량마다 형식을 판단합니다. 수준별(1~5점, 상·중·하, Lv1~3, 기본·심화·전문 등)로 행동이 기술되어 있으면 "BARS", 수준 구분 없는 행동 문장 목록이면 "BOS"입니다. ${hint}
  - BARS는 levels를 높은 수준부터 적습니다. score는 가장 낮은 수준을 1로 하는 숫자, label은 원문의 수준명(없으면 빈 문자열)입니다.
  - 한 수준에 문장이 여러 개면 첫 문장을 anchor에, 나머지를 examples 배열에 넣습니다.
  - 정의가 있으면 definition에, 없으면 빈 문자열을 둡니다.
  - 표 머리글, 안내 문구, 점수표처럼 지표가 아닌 내용은 제외합니다.
  
  <자료>
  ${raw}
  </자료>
  
  다음 JSON 객체 하나만 출력하세요:
  {"competencies":[{"name":"역량명","definition":"","scale":"BOS","items":["원문 지표 문장"]},{"name":"역량명","definition":"","scale":"BARS","levels":[{"score":3,"label":"상","anchor":"원문 문장","examples":[]},{"score":2,"label":"중","anchor":"","examples":[]},{"score":1,"label":"하","anchor":"","examples":[]}]}]}`;
    const r = await ai('imp', '붙여 넣은 지표를 역량별로 정리하고 있어요', prompt);
    if (!r) return;
    if (!Array.isArray(r.competencies) || !r.competencies.length) return void toast('역량과 지표를 찾지 못했습니다. 역량명과 지표 문장이 함께 들어 있는지 확인해 주세요.', 'err');
    const addedList = r.competencies.map(x => addImportedComp(p, x)).filter(Boolean); const added = addedList.length;
    S.ask = null;
    toast(added ? `역량 ${added}개를 불러왔습니다. 원문은 바꾸지 않았습니다.` : '불러올 지표가 없었습니다.', added ? '' : 'err');
    if (added) { S.cur = null; S.step = stepNo(p, 'review'); p.step = Math.max(p.step || 1, S.step); }
    touch(); render();
    return addedList;
  }

  const FNS = { recommendComps, genIndicators, genMoreIndicators, genSkills, fillPerfs, extractFromMaterial, aiCasesFor, fillTasks, matchTasks, reviewPS, classifyComps, adaptLegacy, checkCases, fillLevelKeys, aiReview, aiImport };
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
