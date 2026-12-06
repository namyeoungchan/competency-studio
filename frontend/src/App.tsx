import { useCallback, useEffect, useState } from 'react';
import { AppsView } from './features/apps/AppsView';
import { listApps, type AppVersion } from './features/apps/api';
import { LoginPage } from './features/auth/LoginPage';
import { logout, me, type Me } from './features/auth/api';
import { CreateWorkshopForm } from './features/workshops/CreateWorkshopForm';
import { StopDialog } from './features/workshops/StopDialog';
import { WorkshopDetail } from './features/workshops/WorkshopDetail';
import { WorkshopList } from './features/workshops/WorkshopList';
import * as ws from './features/workshops/api';
import { STATUS, transitional } from './features/workshops/status';
import { ApiError } from './shared/http';

export function App() {
  const [user, setUser] = useState<Me | null | undefined>(undefined);
  const [list, setList] = useState<ws.Workshop[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [events, setEvents] = useState<ws.WorkshopEvent[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [stopping, setStopping] = useState<ws.Workshop | null>(null);
  const [toast, setToast] = useState('');
  const [view, setView] = useState<'workshops' | 'apps'>('workshops');
  const [apps, setApps] = useState<AppVersion[]>([]);

  useEffect(() => {
    me()
      .then(setUser)
      .catch(() => setUser(null));
  }, []);

  const [fast, setFast] = useState(false);

  const fail = useCallback((err: unknown) => {
    if (err instanceof ApiError && err.status === 401) setUser(null);
    setToast(err instanceof Error ? err.message : '요청에 실패했습니다.');
  }, []);

  const refresh = useCallback(async () => {
    const [items, appList] = await Promise.all([ws.listWorkshops(), listApps()]);
    setList(items);
    setApps(appList);
    setFast(items.some((w) => transitional(w.status)));
    const id = selected ?? items[0]?.id ?? null;
    setSelected(id);
    if (id) setEvents(await ws.workshopEvents(id));
  }, [selected]);

  // 상태가 바뀌는 중(서버 만드는 중·켜는 중)이면 5초, 아니면 30초마다 새로 고친다.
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

  async function run(id: string, action: () => Promise<unknown>, done: string) {
    setBusy(id);
    try {
      await action();
      setToast(done);
      await refresh();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  }

  if (user === undefined) return <p className="empty">불러오는 중…</p>;
  if (user === null) return <LoginPage onLogin={setUser} />;

  const current = list.find((w) => w.id === selected) ?? null;
  const count = (s: ws.Workshop['status']) => list.filter((w) => w.status === s).length;

  return (
    <>
      <header className="top">
        <h1>moco 운영 대시보드</h1>
        <nav className="views" aria-label="보기">
          <button aria-pressed={view === 'workshops'} onClick={() => setView('workshops')}>
            워크숍
          </button>
          <button aria-pressed={view === 'apps'} onClick={() => setView('apps')}>
            앱
          </button>
        </nav>
        <span className="spacer" />
        {view === 'workshops' && (
          <button className="btn" onClick={() => setCreating(true)}>
            워크숍 등록
          </button>
        )}
        <span className="sub">{user.email}</span>
        <button className="btn sub" onClick={() => logout().then(() => setUser(null))}>
          로그아웃
        </button>
      </header>
      {view === 'apps' ? (
        <main>
          <AppsView onError={fail} onToast={setToast} />
        </main>
      ) : (
        <main>
          <section className="tiles" aria-label="요약">
            {(['OPEN', 'STARTING', 'READY', 'CLOSED'] as const).map((s) => (
              <div className="tile" key={s}>
                <b>{count(s)}</b>
                <span>{STATUS[s].label}</span>
              </div>
            ))}
          </section>
          {creating && (
            <CreateWorkshopForm
              onCancel={() => setCreating(false)}
              onSubmit={async (w) => {
                const created = await ws.createWorkshop(w);
                setCreating(false);
                setSelected(created.id);
                setToast(`${created.title} 등록됨`);
                await refresh();
              }}
            />
          )}
          <div className="layout">
            <section className="card">
              <WorkshopList
                workshops={list}
                selected={selected}
                busy={busy}
                onSelect={setSelected}
                onToggle={(w) =>
                  w.status === 'OPEN' || w.status === 'STARTING'
                    ? setStopping(w)
                    : run(w.id, () => ws.start(w.id), `${w.title} 켜기 요청`)
                }
              />
            </section>
            {current && (
              <WorkshopDetail
                workshop={current}
                events={events}
                apps={apps}
                busy={busy === current.id}
                onAssignApp={(appId) =>
                  run(current.id, () => ws.assignApp(current.id, appId), '앱 지정 — 서버 다시 배포로 반영')
                }
                onProvision={() => run(current.id, () => ws.provision(current.id), 'Render 서비스를 만드는 중')}
                onStart={() => run(current.id, () => ws.start(current.id), '켜기 요청')}
                onStop={() => setStopping(current)}
                onAutoSchedule={(v) => run(current.id, () => ws.setAutoSchedule(current.id, v), '자동 일정 변경')}
                onError={fail}
              />
            )}
          </div>
        </main>
      )}
      {stopping && (
        <StopDialog
          workshop={stopping}
          onCancel={() => setStopping(null)}
          onConfirm={(reason) => {
            const w = stopping;
            setStopping(null);
            run(w.id, () => ws.stop(w.id, reason), `${w.title} 끄기 요청`);
          }}
        />
      )}
      {toast && (
        <div className="toast" role="status" onAnimationEnd={() => setToast('')}>
          {toast}
        </div>
      )}
    </>
  );
}
