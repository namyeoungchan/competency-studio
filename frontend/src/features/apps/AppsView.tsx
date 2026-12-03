import { useCallback, useEffect, useState, type ChangeEvent, type DragEvent } from 'react';
import { appEvents, listApps, reviewApp, reviewItems, uploadApp, type AppEvent, type AppVersion } from './api';
import { STAGES, building, stage } from './stages';

const at = (iso: string) =>
  new Date(iso).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });

function Stages({ v }: { v: AppVersion }) {
  const s = stage(v.status);
  return (
    <div className="stages">
      {STAGES.map((name, i) => (
        <span
          key={name}
          className={`stage ${s.failed && i === s.at ? 'fail' : i < s.at ? 'done' : i === s.at ? 'now' : ''}`}
        >
          {s.failed && i === s.at ? '✕ ' : i < s.at ? '✓ ' : ''}
          {name}
        </span>
      ))}
    </div>
  );
}

export function AppsView({ onError, onToast }: { onError: (e: unknown) => void; onToast: (t: string) => void }) {
  const [apps, setApps] = useState<AppVersion[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [items, setItems] = useState<string[]>([]);
  const [checks, setChecks] = useState<boolean[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);

  const refresh = useCallback(async () => {
    const list = await listApps();
    setApps(list);
    const id = selected ?? list[0]?.id ?? null;
    setSelected(id);
    if (id !== null) setEvents(await appEvents(id));
  }, [selected]);

  const polling = apps.some((a) => building(a.status));
  useEffect(() => {
    const tick = () => void refresh().catch(onError);
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, polling ? 10_000 : 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [refresh, polling, onError]);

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
        v.status === 'CHECK_FAILED'
          ? `${v.appId} v${v.version}: 검사 실패`
          : `${v.appId} v${v.version} 커밋 → 빌드 시작`,
      );
      await refresh();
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
      onToast(approve ? '승인했습니다' : '반려했습니다');
      await refresh();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }

  const current = apps.find((a) => a.id === selected) ?? null;
  return (
    <>
      <label
        className={`drop${drag ? ' over' : ''}`}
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
      >
        <input
          type="file"
          accept=".zip,application/zip"
          hidden
          disabled={busy}
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            void send(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <strong>{busy ? '올리는 중…' : '앱 zip을 끌어 놓거나 눌러서 고르세요'}</strong>
        <span className="sub">
          컨테이너 앱(moco.json + Dockerfile), 50MB 이하. 검사 → 레포 커밋 → 빌드·스캔 → 운영자 승인 순서로 진행됩니다.
        </span>
      </label>
      <div className="layout">
        <section className="card tbl">
          {apps.length ? (
            <table>
              <thead>
                <tr>
                  <th>앱 · 버전</th>
                  <th>진행</th>
                  <th>상태</th>
                </tr>
              </thead>
              <tbody>
                {apps.map((a) => (
                  <tr
                    key={a.id}
                    className="ws"
                    aria-selected={a.id === selected}
                    tabIndex={0}
                    onClick={() => setSelected(a.id)}
                    onKeyDown={(e) => e.key === 'Enter' && setSelected(a.id)}
                  >
                    <td className="wcol">
                      <div className="title">
                        {a.appId} v{a.version}
                      </div>
                      <div className="sub">
                        {a.uploadedBy} · {at(a.uploadedAt)}
                      </div>
                    </td>
                    <td>
                      <Stages v={a} />
                    </td>
                    <td className="sub">{stage(a.status).label}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="empty">아직 올린 앱이 없습니다.</p>
          )}
        </section>
        {current && (
          <aside className="card detail" aria-label="앱 상세">
            <h2>
              {current.appId} v{current.version}
            </h2>
            <div className="sub">
              {current.fileCount}개 파일 · {(current.sizeBytes / 1024).toFixed(0)}KB · sha256{' '}
              {current.sha256.slice(0, 12)}…
            </div>
            <div style={{ margin: '12px 0' }}>
              <Stages v={current} />
            </div>
            <dl className="info">
              <dt>레포 경로</dt>
              <dd>{current.repoPath ?? '— (커밋하지 않음)'}</dd>
              <dt>커밋</dt>
              <dd>{current.commitSha ? current.commitSha.slice(0, 7) : '—'}</dd>
              <dt>빌드 기록</dt>
              <dd>
                {current.workflowUrl ? (
                  <a href={current.workflowUrl} target="_blank" rel="noreferrer noopener">
                    GitHub Actions 실행 보기
                  </a>
                ) : (
                  '—'
                )}
              </dd>
              {current.reviewedBy && (
                <>
                  <dt>리뷰</dt>
                  <dd>
                    {current.reviewedBy}
                    {current.reviewNote ? ` — ${current.reviewNote}` : ''}
                  </dd>
                </>
              )}
            </dl>
            <h3>검사 결과</h3>
            <pre className="report">{current.checkReport}</pre>
            {current.status === 'BUILT' && (
              <>
                <h3>운영자 리뷰</h3>
                {items.map((t, i) => (
                  <label key={t} className="check review">
                    <input
                      type="checkbox"
                      checked={checks[i] ?? false}
                      onChange={(e) => setChecks(checks.map((c, j) => (j === i ? e.target.checked : c)))}
                    />{' '}
                    {t}
                  </label>
                ))}
                <label>
                  메모 (반려 시 필수)
                  <textarea rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
                </label>
                <div className="actions">
                  <button className="btn" disabled={busy || !checks.every(Boolean)} onClick={() => void review(true)}>
                    승인
                  </button>
                  <button className="btn danger" disabled={busy || !note.trim()} onClick={() => void review(false)}>
                    반려
                  </button>
                </div>
                <p className="note">
                  참가자 입력은 게이트웨이 마스킹 전에 컨테이너를 거치므로, 컨테이너 앱은 운영자 승인 후에만 배포됩니다.
                </p>
              </>
            )}
            {current.status === 'APPROVED' && (
              <p className="note">워크숍 상세에서 이 버전을 골라 “서버 만들기”로 배포합니다.</p>
            )}
            <h3>기록</h3>
            <ul className="log">
              {events.map((e) => (
                <li key={e.id}>
                  <time>{at(e.at)}</time>
                  {e.result} <span className="sub">— {e.actor}</span>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </>
  );
}
