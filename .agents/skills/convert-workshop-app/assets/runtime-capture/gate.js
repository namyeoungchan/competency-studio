/* moco: 참가 코드로 입장. 세션은 서버가 HttpOnly 쿠키로 관리하고, 참가자 개인정보는 받지 않는다 */
async function mocoGate() {
  try { const r = await fetch('/api/me', { credentials: 'same-origin' }); if (r.ok) return; } catch { }
  await new Promise(resolve => {
    const box = document.createElement('div');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'moco-gate-title');
    box.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:#f6f7f9;padding:16px;font-family:inherit';
    box.innerHTML = '<form style="width:100%;max-width:360px;background:#fff;border-radius:16px;padding:28px;box-shadow:0 1px 2px rgba(0,0,0,.06),0 8px 24px rgba(0,0,0,.06);display:grid;gap:14px">'
      + '<h1 id="moco-gate-title" style="margin:0;font-size:20px">역량 스튜디오</h1>'
      + '<p style="margin:0;color:#5b6470;font-size:14px">진행자에게 받은 참가 코드를 입력해 주세요.</p>'
      + '<input id="moco-code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD-2345" aria-label="참가 코드" maxlength="12" '
      + 'style="font:inherit;font-size:18px;letter-spacing:.08em;padding:12px 14px;border:1px solid #d5d9de;border-radius:10px;text-transform:uppercase">'
      + '<p id="moco-err" role="alert" style="margin:0;color:#c0392b;font-size:13px;min-height:1em"></p>'
      + '<button style="font:inherit;font-weight:600;padding:12px;border:0;border-radius:10px;background:#111;color:#fff;cursor:pointer">입장</button></form>';
    document.body.appendChild(box);
    const input = box.querySelector('#moco-code'); const err = box.querySelector('#moco-err'); const btn = box.querySelector('button');
    input.focus();
    box.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault(); err.textContent = ''; btn.disabled = true;
      try {
        const r = await fetch('/api/session', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: input.value.trim() }) });
        const d = await r.json().catch(() => ({}));
        if (r.ok) { box.remove(); resolve(); return; }
        err.textContent = d.code === 'invalid_code' ? '참가 코드가 맞지 않습니다.' : d.code === 'closed' ? '워크숍이 진행 중이 아닙니다.' : d.code === 'rate_limited' ? '잠시 후 다시 시도해 주세요.' : '입장하지 못했습니다. 다시 시도해 주세요.';
      } catch { err.textContent = '서버에 연결하지 못했습니다.'; }
      btn.disabled = false; input.select();
    });
  });
}
