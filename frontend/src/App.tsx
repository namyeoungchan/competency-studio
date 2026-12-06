import { useCallback, useEffect, useState } from 'react';
import { AppsView } from './features/apps/AppsView';
import { listApps, type AppVersion } from './features/apps/api';
import { LoginPage, Logo } from './features/auth/LoginPage';
import { GuidePage } from './features/guide/GuidePage';
import { firstVisit, startTour, type TourKind } from './features/guide/tour';
import { logout, me, type Me } from './features/auth/api';
import { CreateWorkshop } from './features/workshops/CreateWorkshop';
import { DeleteModal } from './features/workshops/DeleteModal';
import { StopModal } from './features/workshops/StopModal';
import { WorkshopsView } from './features/workshops/WorkshopsView';
import * as ws from './features/workshops/api';
import { transitional } from './features/workshops/status';
import { ApiError } from './shared/http';
import { HelpIcon, LogoutIcon } from './shared/icons';
import { Button, Segmented, Spinner, Toast, type ToastMessage } from './shared/ui';

type View = 'workshops' | 'apps' | 'guide';

export function App() {
  const [user, setUser] = useState<Me | null | undefined>(undefined);
  const [list, setList] = useState<ws.Workshop[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [events, setEvents] = useState<ws.WorkshopEvent[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [stopping, setStopping] = useState<ws.Workshop | null>(null);
  const [deleting, setDeleting] = useState<ws.Workshop | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [view, setView] = useState<View>('workshops');
  const [apps, setApps] = useState<AppVersion[]>([]);
  const [leftovers, setLeftovers] = useState<ws.Leftover[]>([]);
  const [fast, setFast] = useState(false);
  const [cfg, setCfg] = useState<ws.Settings>({ baseDomain: '', dnsConfigured: false });

  useEffect(() => {
    me()
      .then(setUser)
      .catch(() => setUser(null));
  }, []);

  const notify = useCallback((text: string) => setToast({ text, tone: 'ok', id: Math.random() }), []);
  const fail = useCallback((err: unknown) => {
    if (err instanceof ApiError && err.status === 401) setUser(null);
    setToast({ text: err instanceof Error ? err.message : '요청에 실패했습니다.', tone: 'error', id: Math.random() });
  }, []);
  const clearToast = useCallback(() => setToast(null), []);

  const refresh = useCallback(async () => {
    const [items, appList, left] = await Promise.all([ws.listWorkshops(), listApps(), ws.dnsLeftovers()]);
    setList(items);
    setApps(appList);
    setLeftovers(left);
    setFast(items.some((w) => transitional(w.status)));
    // 선택은 사용자가 고른 값을 지킨다. 늦게 끝난 새로 고침이 선택을 되돌리지 않게 함수형 갱신만 쓴다.
    setSelected((cur) => (cur && items.some((w) => w.id === cur) ? cur : (items[0]?.id ?? null)));
  }, []);

  // 기록은 선택한 워크숍 기준으로, 목록이 새로 올 때마다 다시 읽는다. 선택이 바뀌면 이전 응답은 버린다.
  useEffect(() => {
    if (!selected) return;
    let live = true;
    ws.workshopEvents(selected)
      .then((e) => live && setEvents(e))
      .catch(fail);
    return () => {
      live = false;
    };
  }, [selected, list, fail]);

  useEffect(() => {
    if (!user) return;
    ws.settings()
      .then(setCfg)
      .catch(() => undefined);
  }, [user]);

  // 서버를 만들거나 켜는 중이면 5초, 아니면 30초마다 새로 고친다.
  useEffect(() => {
    if (!user) return;
    const tick = () => void refresh().catch(fail);
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, fast ? 5_000 : 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [user, fast, refresh, fail]);

  // 다른 화면의 안내면 먼저 그 화면으로 옮긴 뒤 그려질 때까지 잠깐 기다린다.
  function tour(kind: TourKind) {
    setView(kind);
    setTimeout(() => startTour(kind), 450);
  }

  // 처음 들어온 운영자에게 워크숍 화면 안내를 한 번 보여 준다.
  useEffect(() => {
    if (!user) return;
    const t = setTimeout(() => {
      if (firstVisit()) startTour('workshops');
    }, 1200);
    return () => clearTimeout(t);
  }, [user]);

  async function run(id: string, action: () => Promise<unknown>, done: string) {
    setBusy(id);
    try {
      await action();
      notify(done);
      await refresh();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  }

  if (user === undefined) {
    return (
      <div className="grid min-h-dvh place-items-center text-zinc-400">
        <Spinner className="size-5" />
      </div>
    );
  }
  if (user === null) return <LoginPage onLogin={setUser} />;

  const current = list.find((w) => w.id === selected) ?? null;

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-zinc-200/70 bg-zinc-50/80 backdrop-blur-xl dark:border-zinc-800/70 dark:bg-zinc-950/80">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2">
            <Logo />
            <span className="hidden text-sm font-semibold sm:inline">PSI 워크숍 대시보드</span>
          </div>
          <div data-tour="nav">
            <Segmented
              label="보기"
              value={view}
              onChange={setView}
              options={[
                { value: 'workshops', label: '워크숍' },
                { value: 'apps', label: '앱' },
                { value: 'guide', label: '가이드' },
              ]}
            />
          </div>
          <div className="ml-auto flex items-center gap-1">
            <span className="hidden max-w-48 truncate text-[13px] text-zinc-500 md:inline">{user.email}</span>
            <Button
              variant="ghost"
              size="sm"
              aria-label="화면 안내"
              title="화면 안내"
              data-tour="help"
              icon={<HelpIcon />}
              onClick={() => tour(view === 'apps' ? 'apps' : 'workshops')}
            />
            <Button
              variant="ghost"
              size="sm"
              aria-label="로그아웃"
              title="로그아웃"
              icon={<LogoutIcon />}
              onClick={() => void logout().then(() => setUser(null))}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        {view === 'guide' ? (
          <GuidePage onTour={tour} onError={fail} />
        ) : view === 'apps' ? (
          <AppsView onError={fail} onToast={notify} />
        ) : (
          <WorkshopsView
            workshops={list}
            leftovers={leftovers}
            selected={selected}
            busy={busy}
            onSelect={setSelected}
            onCreate={() => setCreating(true)}
            onToggle={(w) =>
              w.status === 'OPEN' || w.status === 'STARTING'
                ? setStopping(w)
                : run(w.id, () => ws.start(w.id), `${w.title} 켜는 중`)
            }
            detail={
              current && {
                workshop: current,
                events,
                apps,
                busy: busy === current.id,
                onAssignApp: (appId) =>
                  run(current.id, () => ws.assignApp(current.id, appId), '앱 지정됨 · 다시 배포해야 반영'),
                onProvision: () => run(current.id, () => ws.provision(current.id), '서버 배포 시작'),
                onStart: () => run(current.id, () => ws.start(current.id), '켜는 중'),
                onStop: () => setStopping(current),
                onAutoSchedule: (v) =>
                  run(current.id, () => ws.setAutoSchedule(current.id, v), v ? '자동 일정 켬' : '자동 일정 끔'),
                onError: fail,
                baseDomain: cfg.baseDomain,
                onRetryDomain: () => run(current.id, () => ws.retryDomain(current.id), '주소 다시 연결 요청'),
                onDelete: () => setDeleting(current),
                onSaveZone: (zoneId) =>
                  run(
                    current.id,
                    () =>
                      ws
                        .saveZone(zoneId)
                        .then((r) => setCfg((c) => ({ ...c, dnsConfigured: r.dns.ready, dns: r.dns }))),
                    'Zone ID 저장 · 기다리던 주소 연결 중',
                  ),
                onSetDomain: (name) =>
                  run(current.id, () => ws.setDomain(current.id, name), name ? '주소 이름 저장됨' : '주소 뗌'),
              }
            }
          />
        )}
      </main>

      <CreateWorkshop
        open={creating}
        baseDomain={cfg.baseDomain}
        onClose={() => setCreating(false)}
        onSubmit={async (w, sub) => {
          const created = await ws.createWorkshop(w);
          if (sub) await ws.setDomain(created.id, sub).catch(fail);
          setCreating(false);
          setSelected(created.id);
          notify(`${created.title} 등록됨`);
          await refresh();
        }}
      />
      <DeleteModal
        workshop={deleting}
        onCancel={() => setDeleting(null)}
        onConfirm={(confirmId, reason) => {
          const w = deleting;
          setDeleting(null);
          if (w) void run(w.id, () => ws.deleteWorkshop(w.id, confirmId, reason), `${w.title} 삭제됨`);
        }}
      />
      <StopModal
        workshop={stopping}
        onCancel={() => setStopping(null)}
        onConfirm={(reason) => {
          const w = stopping;
          setStopping(null);
          if (w) void run(w.id, () => ws.stop(w.id, reason), `${w.title} 끄는 중`);
        }}
      />
      <Toast toast={toast} onDone={clearToast} />
    </div>
  );
}
