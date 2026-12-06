import { useCallback, useEffect, useState, type DragEvent } from 'react';
import { cx } from '../../shared/cx';
import { stamp } from '../../shared/format';
import { CheckIcon, ExternalIcon, PlusIcon, UploadIcon, XIcon } from '../../shared/icons';
import { Button, Card, Empty, Field, Spinner, inputClass } from '../../shared/ui';
import { usePolling } from '../gateway/usePolling';
import { appEvents, listApps, reviewApp, reviewItems, uploadApp, type AppEvent, type AppVersion } from './api';
import { STAGES, building, stage } from './stages';

function StageBadge({ v }: { v: AppVersion }) {
  const s = stage(v.status);
  const tone = s.failed
    ? 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400'
    : v.status === 'APPROVED'
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400'
      : v.status === 'BUILT'
        ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-400'
        : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400';
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        tone,
      )}
    >
      {building(v.status) && <Spinner className="size-2.5" />}
      {s.label}
    </span>
  );
}

function Pipeline({ v }: { v: AppVersion }) {
  const s = stage(v.status);
  return (
    <ol className="grid grid-cols-5 gap-1.5">
      {STAGES.map((name, i) => {
        const done = i < s.at || (v.status === 'APPROVED' && i === s.at);
        const fail = s.failed && i === s.at;
        const now = !done && !fail && i === s.at;
        return (
          <li key={name} className="grid gap-2">
            <span
              className={cx(
                'grid size-6 place-items-center rounded-full text-[11px] font-semibold',
                done && 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900',
                fail && 'bg-red-500 text-white',
                now && 'bg-white text-zinc-900 ring-2 ring-zinc-900 dark:bg-zinc-900 dark:text-white dark:ring-white',
                !done && !fail && !now && 'bg-zinc-100 text-zinc-400 dark:bg-zinc-800',
              )}
            >
              {done ? (
                <CheckIcon className="size-3.5" />
              ) : fail ? (
                <XIcon className="size-3.5" />
              ) : now && building(v.status) ? (
                <Spinner className="size-3" />
              ) : (
                i + 1
              )}
            </span>
            <span className={cx('text-[11px] leading-tight', now || fail ? 'font-semibold' : 'text-zinc-500')}>
              {name}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function AppsView({ onError, onToast }: { onError: (e: unknown) => void; onToast: (t: string) => void }) {
  const [apps, setApps] = useState<AppVersion[] | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [items, setItems] = useState<string[]>([]);
  const [checks, setChecks] = useState<boolean[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);

  // 목록만 새로 고친다. 선택은 사용자가 고른 값을 지키고, 비어 있을 때만 첫 항목을 고른다
  // (늦게 끝난 새로 고침이 방금 고른 항목을 이전 선택으로 되돌리지 않게).
  const load = useCallback(async () => {
    const list = await listApps();
    setApps(list);
    setSelected((cur) => (cur !== null && list.some((a) => a.id === cur) ? cur : (list[0]?.id ?? null)));
  }, []);
  usePolling(load, onError, apps?.some((a) => building(a.status)) ? 10_000 : 60_000);

  // 기록은 선택한 항목 기준으로, 목록이 새로 올 때마다 다시 읽는다. 선택이 바뀌면 이전 응답은 버린다.
  useEffect(() => {
    if (selected === null) return;
    let live = true;
    appEvents(selected)
      .then((e) => live && setEvents(e))
      .catch(onError);
    return () => {
      live = false;
    };
  }, [selected, apps, onError]);

  useEffect(() => {
    reviewItems()
      .then((r) => {
        setItems(r);
        setChecks(r.map(() => false));
      })
      .catch(onError);
  }, [onError]);

  async function send(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const v = await uploadApp(file);
      setSelected(v.id);
      onToast(
        v.status === 'CHECK_FAILED' ? `${v.appId} v${v.version} 검사 실패` : `${v.appId} v${v.version} 빌드 시작`,
      );
      await load();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }

  async function review(approve: boolean) {
    if (selected === null) return;
    setBusy(true);
    try {
      await reviewApp(selected, approve, checks, note);
      setNote('');
      setChecks(items.map(() => false));
      onToast(approve ? '승인됨' : '반려됨');
      await load();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }

  const current = apps?.find((a) => a.id === selected) ?? null;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
      <section className="grid gap-4">
        <h1 className="text-xl font-semibold tracking-tight">앱</h1>
        <label
          data-tour="upload"
          onDragOver={(e: DragEvent) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e: DragEvent) => {
            e.preventDefault();
            setDrag(false);
            void send(e.dataTransfer.files[0]);
          }}
          className={cx(
            'flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed p-5 transition',
            drag
              ? 'border-zinc-900 bg-zinc-100 dark:border-white dark:bg-zinc-800'
              : 'border-zinc-300 bg-white hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:border-zinc-600',
          )}
        >
          <input
            type="file"
            accept=".zip,application/zip"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              void send(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-zinc-100 dark:bg-zinc-800">
            {busy ? <Spinner /> : <UploadIcon className="size-5" />}
          </span>
          <span>
            <span className="block text-sm font-medium">{busy ? '올리는 중' : 'zip 올리기'}</span>
            <span className="block text-xs text-zinc-500">moco.json · Dockerfile 포함, 50MB 이하</span>
          </span>
        </label>
        <Card className="overflow-hidden" tour="app-list">
          {!apps ? null : !apps.length ? (
            <Empty title="올린 앱이 없습니다" />
          ) : (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {apps.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    aria-current={a.id === selected}
                    onClick={() => setSelected(a.id)}
                    className={cx(
                      'flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left transition',
                      a.id === selected
                        ? 'bg-zinc-50 shadow-[inset_2px_0_0_var(--color-zinc-900)] dark:bg-zinc-800/60 dark:shadow-[inset_2px_0_0_var(--color-white)]'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {a.appId} <span className="text-zinc-400">v{a.version}</span>
                      </div>
                      <div className="mt-0.5 truncate text-xs text-zinc-500">
                        {stamp(a.uploadedAt)} · {a.uploadedBy}
                      </div>
                    </div>
                    <StageBadge v={a} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      {current && (
        <Card className="overflow-hidden lg:sticky lg:top-20">
          <div className="grid gap-6 p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate text-lg font-semibold tracking-tight">
                  {current.appId} <span className="text-zinc-400">v{current.version}</span>
                </h2>
                <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                  파일 {current.fileCount}개 · {(current.sizeBytes / 1024).toFixed(0)}KB ·{' '}
                  <span className="font-mono">{current.sha256.slice(0, 10)}</span>
                </p>
              </div>
              <StageBadge v={current} />
            </div>
            <div data-tour="pipeline">
              <Pipeline v={current} />
            </div>
            <dl className="grid gap-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-500">경로</dt>
                <dd className="truncate font-mono text-xs">{current.repoPath ?? '—'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-500">커밋</dt>
                <dd className="font-mono text-xs">{current.commitSha?.slice(0, 7) ?? '—'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-500">빌드</dt>
                <dd>
                  {current.workflowUrl ? (
                    <a
                      href={current.workflowUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline"
                    >
                      GitHub Actions <ExternalIcon className="size-3.5 text-zinc-400" />
                    </a>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
              {current.reviewedBy && (
                <div className="flex justify-between gap-3">
                  <dt className="text-zinc-500">리뷰</dt>
                  <dd className="truncate">
                    {current.reviewedBy}
                    {current.reviewNote ? ` · ${current.reviewNote}` : ''}
                  </dd>
                </div>
              )}
            </dl>
            <details
              className="group rounded-xl bg-zinc-50 dark:bg-zinc-800/50"
              open={current.status === 'CHECK_FAILED'}
            >
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium">
                검사 결과
                <span className="text-zinc-400 transition group-open:rotate-45">
                  <PlusIcon />
                </span>
              </summary>
              <pre className="max-h-56 overflow-auto px-4 pb-4 text-xs leading-relaxed whitespace-pre-wrap text-zinc-600 dark:text-zinc-400">
                {current.checkReport}
              </pre>
            </details>

            {current.status === 'BUILT' && (
              <div data-tour="review" className="grid gap-4 rounded-xl ring-1 ring-zinc-200 p-4 dark:ring-zinc-800">
                <p className="text-sm font-semibold">리뷰</p>
                <div className="grid gap-2.5">
                  {items.map((t, i) => (
                    <label key={t} className="flex cursor-pointer items-start gap-2.5 text-sm">
                      <input
                        type="checkbox"
                        checked={checks[i] ?? false}
                        onChange={(e) => setChecks(checks.map((c, j) => (j === i ? e.target.checked : c)))}
                        className="mt-0.5 size-4 accent-zinc-900 dark:accent-white"
                      />
                      {t}
                    </label>
                  ))}
                </div>
                <Field label="메모" hint="반려할 때 필수">
                  <textarea
                    rows={2}
                    maxLength={300}
                    className={inputClass}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </Field>
                <div className="flex justify-end gap-2">
                  <Button variant="danger" disabled={busy || !note.trim()} onClick={() => void review(false)}>
                    반려
                  </Button>
                  <Button variant="primary" disabled={busy || !checks.every(Boolean)} onClick={() => void review(true)}>
                    승인
                  </Button>
                </div>
              </div>
            )}

            {events.length > 0 && (
              <ol className="relative grid gap-4 border-l border-zinc-200 pl-5 dark:border-zinc-800">
                {events.map((e) => (
                  <li key={e.id} className="relative">
                    <span className="absolute top-1.5 -left-[23.5px] size-2 rounded-full bg-zinc-300 ring-4 ring-white dark:bg-zinc-600 dark:ring-zinc-900" />
                    <p className="text-sm">{e.result}</p>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      {stamp(e.at)} · {e.actor}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
