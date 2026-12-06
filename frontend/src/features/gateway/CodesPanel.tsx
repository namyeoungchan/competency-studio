import { useCallback, useState } from 'react';
import { cx } from '../../shared/cx';
import { DownloadIcon } from '../../shared/icons';
import { Button, Empty, inputClass } from '../../shared/ui';
import { issueCodes, listCodes, type ParticipantCode } from './api';
import { usePolling } from './usePolling';

export function CodesPanel({ workshopId, onError }: { workshopId: string; onError: (e: unknown) => void }) {
  const [codes, setCodes] = useState<ParticipantCode[] | null>(null);
  const [count, setCount] = useState(10);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => setCodes(await listCodes(workshopId)), [workshopId]);
  usePolling(load, onError);

  async function issue() {
    setBusy(true);
    try {
      await issueCodes(workshopId, count);
      await load();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }

  if (!codes) return null;
  const seen = codes.filter((c) => c.firstSeenAt).length;
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex gap-6">
          <div>
            <p className="text-2xl font-semibold tabular-nums">{codes.length}</p>
            <p className="text-xs text-zinc-500">발급</p>
          </div>
          <div>
            <p className="text-2xl font-semibold tabular-nums">{seen}</p>
            <p className="text-xs text-zinc-500">접속</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={1}
            max={500}
            value={count}
            aria-label="발급할 개수"
            onChange={(e) => setCount(Math.max(1, Math.min(500, Number(e.target.value) || 1)))}
            className={cx(inputClass, 'h-9 w-20 py-0 tabular-nums')}
          />
          <Button variant="primary" loading={busy} onClick={() => void issue()}>
            발급
          </Button>
          {codes.length > 0 && (
            <a
              href={`/api/workshops/${workshopId}/codes.csv`}
              download
              aria-label="CSV 내려받기"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-zinc-600 ring-1 ring-zinc-200 ring-inset hover:bg-zinc-50 dark:text-zinc-300 dark:ring-zinc-800 dark:hover:bg-zinc-800"
            >
              <DownloadIcon /> CSV
            </a>
          )}
        </div>
      </div>
      {codes.length ? (
        <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {codes.map((c) => (
            <li key={c.code}>
              <button
                type="button"
                title="복사"
                onClick={() => void navigator.clipboard.writeText(c.code).then(() => setCopied(c.code))}
                className={cx(
                  'flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 font-mono text-[13px] ring-1 ring-inset transition',
                  c.firstSeenAt
                    ? 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/20'
                    : 'text-zinc-600 ring-zinc-200 hover:bg-zinc-50 dark:text-zinc-400 dark:ring-zinc-800 dark:hover:bg-zinc-800',
                )}
              >
                {c.code}
                <span className="font-sans text-[11px] opacity-70">
                  {copied === c.code ? '복사됨' : c.firstSeenAt ? '접속' : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="발급한 코드가 없습니다" />
      )}
    </div>
  );
}
