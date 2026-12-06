import { useCallback, useState } from 'react';
import { cx } from '../../shared/cx';
import { num, won } from '../../shared/format';
import { DownloadIcon } from '../../shared/icons';
import { Empty, Segmented } from '../../shared/ui';
import { usage, type UsageGroup, type UsageSummary } from './api';
import { budgetState } from './budget';
import { usePolling } from './usePolling';

const GROUPS: { value: UsageGroup; label: string }[] = [
  { value: 'participant', label: '참가자' },
  { value: 'day', label: '일차' },
  { value: 'label', label: '기능' },
  { value: 'app', label: '앱' },
  { value: 'model', label: '모델' },
];

const BAR = { ok: 'bg-emerald-500', warning: 'bg-amber-500', critical: 'bg-red-500' } as const;

export function UsagePanel({ workshopId, onError }: { workshopId: string; onError: (e: unknown) => void }) {
  const [group, setGroup] = useState<UsageGroup>('participant');
  const [s, setS] = useState<UsageSummary | null>(null);
  const load = useCallback(async () => setS(await usage(workshopId, group)), [workshopId, group]);
  usePolling(load, onError);
  if (!s) return null;

  const b = budgetState(s.total.costKrw, s.budgetKrw);
  const pct = Math.round(b.ratio * 100);
  return (
    <div className="grid gap-5">
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-2xl font-semibold tabular-nums">{won(s.total.costKrw, 1)}</p>
          <p className="text-sm text-zinc-500 tabular-nums">
            {s.budgetKrw > 0 ? `${won(s.budgetKrw)} 중 ${pct}%` : '예산 미설정'}
          </p>
        </div>
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"
          role="meter"
          aria-label="AI 예산 사용률"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(100, pct)}
        >
          <div
            className={cx('h-full rounded-full transition-all', BAR[b.tone])}
            style={{ width: `${Math.min(100, b.ratio * 100)}%` }}
          />
        </div>
        {b.tone !== 'ok' && (
          <p className={cx('mt-2 text-xs font-medium', b.tone === 'critical' ? 'text-red-600' : 'text-amber-600')}>
            {b.label}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="-mx-1 overflow-x-auto px-1">
          <Segmented size="sm" label="묶음" options={GROUPS} value={group} onChange={setGroup} />
        </div>
        <a
          href={`/api/workshops/${workshopId}/usage.csv?group=${group}`}
          download
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-zinc-600 ring-1 ring-zinc-200 ring-inset hover:bg-zinc-50 dark:text-zinc-300 dark:ring-zinc-800 dark:hover:bg-zinc-800"
        >
          <DownloadIcon /> CSV
        </a>
      </div>

      {s.rows.length ? (
        <div className="-mx-5 overflow-x-auto sm:-mx-6">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-100 text-xs text-zinc-500 dark:border-zinc-800">
                <th className="px-5 py-2 text-left font-medium sm:px-6">
                  {GROUPS.find((g) => g.value === group)?.label}
                </th>
                <th className="px-2 py-2 text-right font-medium">호출</th>
                <th className="px-2 py-2 text-right font-medium">입력</th>
                <th className="px-2 py-2 text-right font-medium">출력</th>
                <th className="px-5 py-2 text-right font-medium sm:px-6">요금</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {s.rows.map((r) => (
                <tr key={r.key} className="border-b border-zinc-50 dark:border-zinc-800/60">
                  <td className={cx('px-5 py-2.5 sm:px-6', group === 'participant' && 'font-mono text-[13px]')}>
                    {r.key}
                  </td>
                  <td className="px-2 py-2.5 text-right text-zinc-500">{num(r.calls)}</td>
                  <td className="px-2 py-2.5 text-right text-zinc-500">
                    {num(r.inputTokens + r.cacheReadTokens + r.cacheWriteTokens)}
                  </td>
                  <td className="px-2 py-2.5 text-right text-zinc-500">{num(r.outputTokens)}</td>
                  <td className="px-5 py-2.5 text-right font-medium sm:px-6">{won(r.costKrw, 1)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="tabular-nums">
              <tr className="font-semibold">
                <td className="px-5 py-2.5 sm:px-6">합계</td>
                <td className="px-2 py-2.5 text-right">{num(s.total.calls)}</td>
                <td className="px-2 py-2.5 text-right">
                  {num(s.total.inputTokens + s.total.cacheReadTokens + s.total.cacheWriteTokens)}
                </td>
                <td className="px-2 py-2.5 text-right">{num(s.total.outputTokens)}</td>
                <td className="px-5 py-2.5 text-right sm:px-6">{won(s.total.costKrw, 1)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <Empty title="아직 AI 호출이 없습니다" />
      )}
    </div>
  );
}
