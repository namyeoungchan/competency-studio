import { useState, type ReactNode } from 'react';
import { cx } from '../../shared/cx';
import { range, stamp, won } from '../../shared/format';
import { ArrowLeftIcon, RefreshIcon } from '../../shared/icons';
import { Button, Card, Switch, Tabs, inputClass } from '../../shared/ui';
import type { AppVersion } from '../apps/api';
import { CodesPanel } from '../gateway/CodesPanel';
import { UsagePanel } from '../gateway/UsagePanel';
import type { Workshop, WorkshopEvent } from './api';
import { AddressRow } from './AddressRow';
import { StatusBadge } from './StatusBadge';
import { planOf } from './plans';
import { FLOW, STATUS, actions, deletable, nextAction } from './status';

export type DetailProps = {
  workshop: Workshop;
  events: WorkshopEvent[];
  apps: AppVersion[];
  busy: boolean;
  onAssignApp: (appVersionId: number) => void;
  onProvision: () => void;
  onStart: () => void;
  onStop: () => void;
  onAutoSchedule: (v: boolean) => void;
  onError: (e: unknown) => void;
  onSetDomain: (name: string) => void;
  onRetryDomain: () => void;
  onSaveZone: (zoneId: string) => void;
  onDelete: () => void;
  baseDomain: string;
  onBack: () => void;
};

type Tab = 'overview' | 'codes' | 'usage' | 'log';

function Row({ label, children, tour }: { label: string; children: ReactNode; tour?: string }) {
  return (
    <div
      data-tour={tour}
      className="grid grid-cols-[88px_minmax(0,1fr)] items-center gap-3 py-3 text-sm sm:grid-cols-[112px_minmax(0,1fr)]"
    >
      <dt className="text-zinc-500">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

export function WorkshopDetail(p: DetailProps) {
  const w = p.workshop;
  const [tab, setTab] = useState<Tab>('overview');
  const can = actions(w.status);
  const idx = FLOW.indexOf(w.status);
  const frozen = w.status === 'OPEN' || w.status === 'STARTING' || w.status === 'PROVISIONING';

  return (
    <Card className="overflow-hidden" tour="detail">
      <div className="p-5 sm:p-6">
        <Button variant="ghost" size="sm" icon={<ArrowLeftIcon />} onClick={p.onBack} className="-ml-2 mb-3 lg:hidden">
          목록
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[13px] text-zinc-500">{w.customer}</p>
            <h2 className="mt-0.5 text-lg font-semibold tracking-tight">{w.title}</h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StatusBadge status={w.status} />
              <span className="font-mono text-xs text-zinc-400">{w.id}</span>
            </div>
          </div>
          <div className="flex gap-2" data-tour="actions">
            {can.includes('provision') && (
              <Button
                variant={w.status === 'DRAFT' ? 'primary' : 'secondary'}
                loading={p.busy}
                icon={w.renderServiceId ? <RefreshIcon /> : undefined}
                onClick={p.onProvision}
              >
                {w.renderServiceId ? '다시 배포' : '서버 만들기'}
              </Button>
            )}
            {w.status === 'PROVISIONING' && (
              <Button variant="secondary" loading>
                서버 준비 중
              </Button>
            )}
            {can.includes('start') && (
              <Button variant="primary" disabled={p.busy} onClick={p.onStart}>
                켜기
              </Button>
            )}
            {can.includes('stop') && (
              <Button variant="danger" disabled={p.busy} onClick={p.onStop}>
                끄기
              </Button>
            )}
          </div>
        </div>
        <ol className="mt-6 grid grid-cols-6 gap-1" aria-label="진행 단계" data-tour="progress">
          {FLOW.map((s, i) => (
            <li key={s} className="grid gap-1.5">
              <span
                className={cx(
                  'h-1 rounded-full',
                  i < idx
                    ? 'bg-zinc-900 dark:bg-zinc-200'
                    : i === idx
                      ? 'bg-emerald-500'
                      : 'bg-zinc-200 dark:bg-zinc-800',
                )}
              />
              <span
                className={cx(
                  'truncate text-[11px]',
                  i === idx ? 'font-semibold text-zinc-900 dark:text-white' : 'hidden text-zinc-400 sm:block',
                )}
              >
                {STATUS[s].label}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div className="px-5 sm:px-6">
        <div data-tour="tabs">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'overview', label: '개요' },
              { value: 'codes', label: '참가자' },
              { value: 'usage', label: 'AI 사용량' },
              { value: 'log', label: '기록', count: p.events.length },
            ]}
          />
        </div>
      </div>

      <div className="p-5 sm:p-6">
        {tab === 'overview' && (
          <dl className="-my-3 divide-y divide-zinc-100 dark:divide-zinc-800">
            <Row label="일정">{range(w.startAt, w.endAt)}</Row>
            <Row label="참가 주소" tour="address">
              <AddressRow
                key={w.subdomain ?? ''}
                w={w}
                baseDomain={p.baseDomain}
                busy={p.busy}
                onSave={p.onSetDomain}
                onRetry={p.onRetryDomain}
                onSaveZone={p.onSaveZone}
              />
            </Row>
            <Row label="앱" tour="app">
              <select
                value={w.appVersionId ?? ''}
                disabled={p.busy || frozen}
                onChange={(e) => e.target.value && p.onAssignApp(Number(e.target.value))}
                className={cx(inputClass, 'h-9 py-0')}
                aria-label="배포할 앱 버전"
              >
                <option value="">기본 앱</option>
                {p.apps
                  .filter((a) => a.status === 'APPROVED')
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.appId} v{a.version}
                    </option>
                  ))}
              </select>
            </Row>
            <Row label="자동 일정" tour="auto">
              <div className="flex items-center gap-3">
                <Switch label="자동 일정" checked={w.autoSchedule} disabled={p.busy} onChange={p.onAutoSchedule} />
                <span className="truncate text-zinc-500">{nextAction(w)}</span>
              </div>
            </Row>
            <Row label="인원 · 예산">
              {w.participantsPlanned}명 · {won(w.budgetKrw)}
            </Row>
            <Row label="서버" tour="plan">
              <span className="grid gap-0.5">
                <span>
                  {planOf(w.plan)?.label ?? w.plan}
                  <span className="text-zinc-500">
                    {' '}
                    · {planOf(w.plan)?.spec} · 동시 약 {planOf(w.plan)?.people}명 ·{' '}
                    {planOf(w.plan)?.usdMonth ? `$${planOf(w.plan)?.usdMonth}/월` : '무료'}
                  </span>
                </span>
                {w.participantsPlanned > (planOf(w.plan)?.people ?? Infinity) && (
                  <span className="text-xs font-medium text-amber-600">
                    예상 인원 {w.participantsPlanned}명보다 작은 사양
                  </span>
                )}
                <span className="font-mono text-xs text-zinc-400">{w.renderServiceId ?? '서버 없음'}</span>
              </span>
            </Row>
            {deletable(w.status) && (
              <div className="pt-4">
                <button
                  type="button"
                  onClick={p.onDelete}
                  disabled={p.busy}
                  className="cursor-pointer text-[13px] font-medium text-red-600 underline-offset-4 hover:underline disabled:opacity-50"
                >
                  워크숍 삭제
                </button>
              </div>
            )}
          </dl>
        )}
        {tab === 'codes' && <CodesPanel workshopId={w.id} onError={p.onError} />}
        {tab === 'usage' && <UsagePanel workshopId={w.id} onError={p.onError} />}
        {tab === 'log' && (
          <ol className="relative grid gap-5 border-l border-zinc-200 pl-5 dark:border-zinc-800">
            {p.events.map((e) => (
              <li key={e.id} className="relative">
                <span className="absolute top-1.5 -left-[23.5px] size-2 rounded-full bg-zinc-300 ring-4 ring-white dark:bg-zinc-600 dark:ring-zinc-900" />
                <p className="text-sm">{e.result}</p>
                {e.reason && <p className="mt-0.5 text-sm text-zinc-500">사유: {e.reason}</p>}
                <p className="mt-1 text-xs text-zinc-400">
                  {stamp(e.at)} · {e.actor}
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Card>
  );
}
