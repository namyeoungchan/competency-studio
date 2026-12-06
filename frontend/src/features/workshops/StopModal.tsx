import { useState } from 'react';
import { Button, Field, Modal, inputClass } from '../../shared/ui';
import type { Workshop } from './api';

export function StopModal(props: {
  workshop: Workshop | null;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  const close = () => {
    setReason('');
    props.onCancel();
  };
  return (
    <Modal open={!!props.workshop} onClose={close} title="서버 끄기">
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          props.onConfirm(reason.trim());
          setReason('');
        }}
      >
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          <b className="font-semibold text-zinc-900 dark:text-white">{props.workshop?.title}</b> 참가자 화면이 바로
          닫힙니다.
        </p>
        <Field label="사유">
          <textarea
            rows={2}
            maxLength={200}
            className={inputClass}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="기록에 남습니다"
            autoFocus
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={close}>
            취소
          </Button>
          <Button
            variant="primary"
            className="bg-red-600 text-white hover:bg-red-500 dark:bg-red-600 dark:text-white dark:hover:bg-red-500"
            disabled={!reason.trim()}
          >
            끄기
          </Button>
        </div>
      </form>
    </Modal>
  );
}
