import { useState } from 'react';
import { Button, Field, Modal, inputClass } from '../../shared/ui';
import type { Workshop } from './api';

/** 워크숍 삭제 확인. 지우는 것과 남는 것을 보여 주고, 워크숍 ID를 직접 입력해야 지운다. */
export function DeleteModal(props: {
  workshop: Workshop | null;
  onCancel: () => void;
  onConfirm: (confirmId: string, reason: string) => void;
}) {
  const [typed, setTyped] = useState('');
  const [reason, setReason] = useState('');
  const w = props.workshop;
  const close = () => {
    setTyped('');
    setReason('');
    props.onCancel();
  };
  return (
    <Modal open={!!w} onClose={close} title="워크숍 삭제">
      {w && (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (typed.trim() !== w.id) return;
            props.onConfirm(typed.trim(), reason.trim());
            setTyped('');
            setReason('');
          }}
        >
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            <b className="font-semibold text-zinc-900 dark:text-white">{w.title}</b>을 지웁니다. 되돌릴 수 없습니다.
          </p>
          <div className="grid gap-2 rounded-xl bg-zinc-50 p-3.5 text-[13px] dark:bg-zinc-800/50">
            <p>
              <b className="text-red-600">지워짐</b> · 참가 코드, 참가자 저장 데이터, 게이트웨이 토큰
              {w.subdomain ? ', 참가 주소 연결(Render)' : ', 워크숍 서버'}
            </p>
            {w.subdomain && (
              <p>
                <b className="text-amber-600">DNS 정리 대기</b> · {w.subdomain} CNAME은 지우지 않습니다. 주소 보호를
                위해 서버는 꺼 두고, DNS 관리자가 레코드를 지우면 자동으로 지워집니다.
              </p>
            )}
            <p>
              <b className="text-zinc-900 dark:text-white">남음</b> · AI 사용량·요금 기록, 작업 기록 (정산용). 필요하면
              지우기 전에 사용량 CSV를 받아 두세요.
            </p>
          </div>
          <Field label={`확인을 위해 워크숍 ID를 입력 (${w.id})`}>
            <input
              className={`${inputClass} font-mono`}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={w.id}
              autoFocus
              autoComplete="off"
            />
          </Field>
          <Field label="사유 (선택)">
            <input className={inputClass} value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={close}>
              취소
            </Button>
            <Button
              variant="primary"
              className="bg-red-600 text-white hover:bg-red-500 dark:bg-red-600 dark:text-white dark:hover:bg-red-500"
              disabled={typed.trim() !== w.id}
            >
              삭제
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
