import { useState, type FormEvent } from 'react';
import { AlertIcon } from '../../shared/icons';
import { Button, Field, Modal, Switch, inputClass } from '../../shared/ui';
import type { NewWorkshop } from './api';

const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function initial() {
  const tomorrow = new Date(Date.now() + 86_400_000);
  tomorrow.setHours(9, 0, 0, 0);
  return {
    id: '',
    customer: '',
    title: '',
    startAt: local(tomorrow),
    endAt: local(new Date(tomorrow.getTime() + 9 * 3_600_000)),
    participantsPlanned: 20,
    budgetKrw: 400_000,
    plan: 'free',
    autoSchedule: false,
  };
}

export function CreateWorkshop(props: {
  open: boolean;
  onClose: () => void;
  onSubmit: (w: NewWorkshop) => Promise<void>;
}) {
  const [f, setF] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF({ ...f, [k]: v });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await props.onSubmit({
        ...f,
        startAt: new Date(f.startAt).toISOString(),
        endAt: new Date(f.endAt).toISOString(),
      });
      setF(initial());
    } catch (err) {
      setError(err instanceof Error ? err.message : '등록하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={props.open} onClose={props.onClose} title="새 워크숍" side>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="제목">
          <input
            className={inputClass}
            value={f.title}
            onChange={(e) => set('title', e.target.value)}
            maxLength={80}
            required
            autoFocus
          />
        </Field>
        <Field label="고객사">
          <input
            className={inputClass}
            value={f.customer}
            onChange={(e) => set('customer', e.target.value)}
            maxLength={60}
            required
          />
        </Field>
        <Field label="ID" hint="ws-로 시작, 영문 소문자·숫자·하이픈">
          <input
            className={`${inputClass} font-mono`}
            value={f.id}
            onChange={(e) => set('id', e.target.value.toLowerCase())}
            placeholder="ws-garam-0115"
            pattern="ws-[a-z0-9-]{3,36}"
            required
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="시작">
            <input
              type="datetime-local"
              className={inputClass}
              value={f.startAt}
              onChange={(e) => set('startAt', e.target.value)}
              required
            />
          </Field>
          <Field label="종료">
            <input
              type="datetime-local"
              className={inputClass}
              value={f.endAt}
              onChange={(e) => set('endAt', e.target.value)}
              required
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="인원">
            <input
              type="number"
              min={1}
              max={500}
              className={inputClass}
              value={f.participantsPlanned}
              onChange={(e) => set('participantsPlanned', Number(e.target.value))}
            />
          </Field>
          <Field label="AI 예산 (원)">
            <input
              type="number"
              min={0}
              step={10000}
              className={inputClass}
              value={f.budgetKrw}
              onChange={(e) => set('budgetKrw', Number(e.target.value))}
            />
          </Field>
        </div>
        <Field label="서버 사양">
          <select className={inputClass} value={f.plan} onChange={(e) => set('plan', e.target.value)}>
            <option value="free">Free · 테스트</option>
            <option value="starter">Starter</option>
            <option value="standard">Standard</option>
          </select>
        </Field>
        <div className="flex items-center justify-between gap-4 rounded-xl bg-zinc-50 p-3.5 dark:bg-zinc-800/50">
          <div>
            <p className="text-sm font-medium">자동 일정</p>
            <p className="text-xs text-zinc-500">시작 24시간 전 켜고, 종료 1시간 뒤 끔</p>
          </div>
          <Switch label="자동 일정" checked={f.autoSchedule} onChange={(v) => set('autoSchedule', v)} />
        </div>
        {error && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-400"
          >
            <AlertIcon className="mt-0.5 shrink-0" />
            {error}
          </p>
        )}
        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={props.onClose}>
            취소
          </Button>
          <Button variant="primary" loading={busy}>
            등록
          </Button>
        </div>
      </form>
    </Modal>
  );
}
