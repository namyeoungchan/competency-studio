import { useState } from 'react';
import type { Workshop } from './api';

export function StopDialog(props: { workshop: Workshop; onConfirm: (reason: string) => void; onCancel: () => void }) {
  const [reason, setReason] = useState('');
  return (
    <div className="backdrop" role="dialog" aria-modal="true" aria-labelledby="stop-title">
      <div className="card dialog">
        <h3 id="stop-title">{props.workshop.title} 서버를 끌까요?</h3>
        <p>참가자 화면이 닫히고, 다시 켜기 전까지 접속할 수 없습니다. 다른 워크숍 서버에는 영향이 없습니다.</p>
        <label>
          사유 (기록에 남습니다)
          <textarea rows={2} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <div className="actions end">
          <button className="btn sub" onClick={props.onCancel}>
            취소
          </button>
          <button className="btn danger" disabled={!reason.trim()} onClick={() => props.onConfirm(reason.trim())}>
            끄기
          </button>
        </div>
      </div>
    </div>
  );
}
