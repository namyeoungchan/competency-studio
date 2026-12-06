import { useState, type FormEvent } from 'react';
import { cx } from '../../shared/cx';
import { won } from '../../shared/format';
import { AlertIcon } from '../../shared/icons';
import { Button, Field, Modal, Switch, inputClass } from '../../shared/ui';
import type { NewWorkshop } from './api';
import { KRW_PER_USD, PLANS, estimateUsd, recommend, runningHours } from './plans';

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
    plan: 'starter',
    autoSchedule: false,
  };
}

export function CreateWorkshop(props: {
  open: boolean;
  baseDomain: string;
  onClose: () => void;
  onSubmit: (w: NewWorkshop, subdomain: string) => Promise<void>;
}) {
  const [f, setF] = useState(initial);
  const [sub, setSub] = useState('');
  const [planTouched, setPlanTouched] = useState(false);
  const recommended = recommend(f.participantsPlanned);
  const hours = runningHours(f.startAt, f.endAt, f.autoSchedule);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF({ ...f, [k]: v });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await props.onSubmit(
        { ...f, startAt: new Date(f.startAt).toISOString(), endAt: new Date(f.endAt).toISOString() },
        sub,
      );
      setF(initial());
      setSub('');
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
        {props.baseDomain && (
          <Field label="참가 주소 (선택)" hint="서버를 만들면 이 주소로 연결됩니다. 나중에 정해도 됩니다">
            <div className="flex items-center gap-1.5">
              <input
                className={`${inputClass} font-mono`}
                value={sub}
                onChange={(e) => setSub(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                placeholder="samsung-leader"
                pattern="[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])"
                maxLength={40}
              />
              <span className="shrink-0 text-sm text-zinc-500">.{props.baseDomain}</span>
            </div>
          </Field>
        )}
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
              onChange={(e) => {
                const n = Number(e.target.value);
                setF({ ...f, participantsPlanned: n, plan: planTouched ? f.plan : recommend(n) });
              }}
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
        <fieldset className="grid gap-2">
          <legend className="mb-1.5 text-[13px] font-medium text-zinc-700 dark:text-zinc-300">서버 사양</legend>
          {PLANS.map((pl) => {
            const est = estimateUsd(pl, hours);
            const chosen = f.plan === pl.id;
            return (
              <label
                key={pl.id}
                className={cx(
                  'flex cursor-pointer items-start gap-3 rounded-xl p-3 ring-inset transition',
                  chosen
                    ? 'bg-zinc-50 ring-2 ring-zinc-900 dark:bg-zinc-800/50 dark:ring-white'
                    : 'ring-1 ring-zinc-200 hover:bg-zinc-50 dark:ring-zinc-800 dark:hover:bg-zinc-800/40',
                )}
              >
                <input
                  type="radio"
                  name="plan"
                  value={pl.id}
                  checked={chosen}
                  onChange={() => {
                    setPlanTouched(true);
                    set('plan', pl.id);
                  }}
                  className="mt-1 accent-zinc-900 dark:accent-white"
                />
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="flex items-center gap-2">
                    <span className="text-sm font-semibold">{pl.label}</span>
                    {recommended === pl.id && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
                        추천
                      </span>
                    )}
                    <span className="ml-auto text-sm font-semibold tabular-nums">
                      {pl.usdMonth ? `$${pl.usdMonth}/월` : '무료'}
                    </span>
                  </span>
                  <span className="text-xs text-zinc-500">
                    {pl.spec} · 동시 약 {pl.people}명 · {pl.note}
                  </span>
                  {pl.usdMonth > 0 && (
                    <span className="text-xs text-zinc-500 tabular-nums">
                      이 일정({Math.round(hours)}시간) 약 ${est.toFixed(2)} ≈ {won(est * KRW_PER_USD)}
                    </span>
                  )}
                  {f.participantsPlanned > pl.people && (
                    <span className="text-xs font-medium text-amber-600">
                      예상 인원 {f.participantsPlanned}명보다 작음
                    </span>
                  )}
                </span>
              </label>
            );
          })}
          <p className="text-xs text-zinc-400">
            Render 요금 기준, 서버가 켜져 있는 시간만큼 초 단위 과금. 인원은 동시 접속 추정치이고 AI 응답 속도는 AI
            예산·동시 처리 한도에 따라 달라집니다.
          </p>
        </fieldset>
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
