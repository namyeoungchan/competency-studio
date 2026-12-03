// 브라우저 코드: 프롬프트 문구가 없다. 서버 API(/api/*)에 값만 보내고, 결과는 textContent로 넣는다.
const $ = s => document.querySelector(s);
const ERR = { session_expired: '참가 코드를 다시 입력해 주세요.', invalid_code: '참가 코드를 확인해 주세요.', budget_exceeded: '이번 워크숍의 AI 사용 한도에 도달했습니다.', rate_limited: '요청이 몰렸습니다. 잠시 후 다시 눌러 주세요.', invalid_vars: '입력 길이를 확인해 주세요.', closed: '워크숍이 종료되었습니다.' };
let items = [];
async function api(method, url, body) {
  const r = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw d;
  return d;
}
const say = t => { $('#msg').textContent = t || ''; };
function show() {
  $('#items').replaceChildren(...items.map(x => Object.assign(document.createElement('li'), { textContent: x.text })));
}
async function save() { await api('PUT', '/api/project', { topic: $('#topic').value, items }).catch(() => say('저장하지 못했습니다.')); }
async function suggest(more) {
  say('아이디어를 찾고 있어요…');
  try {
    const r = await api('POST', '/api/ideas', { topic: $('#topic').value, more, existing: more ? items : [] });
    items = more ? [...items, ...r.items] : r.items; show(); say(''); save();
  } catch (e) { say(ERR[e.code] || '일시적인 오류입니다. 다시 시도해 주세요.'); if (e.code === 'session_expired') location.reload(); }
}
async function enter(code) {
  const { participant } = await api('POST', '/api/session', { code });
  $('#who').textContent = participant.code; $('#enter').hidden = true; $('#work').hidden = false;
  const doc = await api('GET', '/api/project').catch(() => null);
  if (doc) { $('#topic').value = doc.topic || ''; items = doc.items || []; show(); }
}
$('#code-form').addEventListener('submit', e => { e.preventDefault(); enter($('#code').value.trim()).catch(err => say(ERR[err.code] || '입장하지 못했습니다.')); });
$('#suggest').addEventListener('click', () => suggest(false));
$('#more').addEventListener('click', () => suggest(true));
api('GET', '/api/project').then(doc => { $('#enter').hidden = true; $('#work').hidden = false; if (doc) { $('#topic').value = doc.topic || ''; items = doc.items || []; show(); } }).catch(() => {});
