import { useMemo, useState } from 'react';
import { cx } from '../../shared/cx';
import { range } from '../../shared/format';
import { PlusIcon, SearchIcon } from '../../shared/icons';
import { Button, Card, Empty, Switch, inputClass } from '../../shared/ui';
import type { Leftover, Workshop } from './api';
import { LeftoverBanner } from './LeftoverBanner';
import { StatusBadge, StatusDot } from './StatusBadge';
import { WorkshopDetail, type DetailProps } from './WorkshopDetail';
import { actions, type Status } from './status';

type Filter = 'all' | 'open' | 'moving' | 'idle' | 'closed';

const FILTERS: { value: Filter; label: string; match: (s: Status) => boolean }[] = [
  { value: 'all', label: '전체', match: () => true },
  { value: 'open', label: '진행 중', match: (s) => s === 'OPEN' },
  { value: 'moving', label: '전환 중', match: (s) => s === 'PROVISIONING' || s === 'STARTING' },
  { value: 'idle', label: '대기', match: (s) => s === 'DRAFT' || s === 'READY' },
  { value: 'closed', label: '종료', match: (s) => s === 'CLOSED' },
];

export function WorkshopsView(props: {
  workshops: Workshop[];
  selected: string | null;
  busy: string | null;
  onSelect: (id: string) => void;
  onToggle: (w: Workshop) => void;
  onCreate: () => void;
  detail: Omit<DetailProps, 'onBack'> | null;
  leftovers: Leftover[];
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);

  const shown = useMemo(() => {
    const match = FILTERS.find((x) => x.value === filter)?.match ?? (() => true);
    const q = query.trim().toLowerCase();
    return props.workshops.filter(
      (w) => match(w.status) && (!q || `${w.title} ${w.customer} ${w.id}`.toLowerCase().includes(q)),
    );
  }, [props.workshops, filter, query]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
      <section className="grid gap-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight">워크숍</h1>
          <Button variant="primary" icon={<PlusIcon />} onClick={props.onCreate} data-tour="new">
            새 워크숍
          </Button>
        </div>
        <LeftoverBanner items={props.leftovers} />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="-mx-1 flex gap-1 overflow-x-auto px-1" data-tour="filters">
            {FILTERS.map((f) => {
              const n = props.workshops.filter((w) => f.match(w.status)).length;
              return (
                <button
                  key={f.value}
                  type="button"
                  aria-pressed={filter === f.value}
                  onClick={() => setFilter(f.value)}
                  className={cx(
                    'flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium whitespace-nowrap transition',
                    filter === f.value
                      ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
                      : 'text-zinc-600 hover:bg-zinc-200/60 dark:text-zinc-400 dark:hover:bg-zinc-800',
                  )}
                >
                  {f.label}
                  <span className="tabular-nums opacity-60">{n}</span>
                </button>
              );
            })}
          </div>
          <div className="relative sm:ml-auto sm:w-52" data-tour="search">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="검색"
              aria-label="워크숍 검색"
              className={cx(inputClass, 'h-9 py-0 pl-9')}
            />
          </div>
        </div>
        <Card className="overflow-hidden" tour="list">
          {!props.workshops.length ? (
            <Empty title="워크숍이 없습니다">
              <Button variant="primary" size="sm" icon={<PlusIcon />} onClick={props.onCreate} className="mt-2">
                새 워크숍
              </Button>
            </Empty>
          ) : !shown.length ? (
            <Empty title="조건에 맞는 워크숍이 없습니다" />
          ) : (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {shown.map((w, i) => {
                const can = actions(w.status);
                const on = w.status === 'OPEN' || w.status === 'STARTING';
                const moving = w.status === 'PROVISIONING' || w.status === 'STARTING' || props.busy === w.id;
                const active = w.id === props.selected;
                return (
                  <li key={w.id}>
                    <div
                      role="button"
                      tabIndex={0}
                      aria-current={active}
                      onClick={() => {
                        props.onSelect(w.id);
                        setMobileOpen(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          props.onSelect(w.id);
                          setMobileOpen(true);
                        }
                      }}
                      className={cx(
                        'group flex cursor-pointer items-center gap-3 px-4 py-3.5 transition outline-none',
                        'focus-visible:bg-zinc-50 dark:focus-visible:bg-zinc-800/50',
                        active
                          ? 'bg-zinc-50 shadow-[inset_2px_0_0_var(--color-zinc-900)] dark:bg-zinc-800/60 dark:shadow-[inset_2px_0_0_var(--color-white)]'
                          : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40',
                      )}
                    >
                      <span className="sm:hidden">
                        <StatusDot status={w.status} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{w.title}</div>
                        <div className="mt-0.5 truncate text-xs text-zinc-500">
                          {w.customer} · {range(w.startAt, w.endAt)} · {w.participantsPlanned}명
                        </div>
                      </div>
                      <div className="hidden sm:block">
                        <StatusBadge status={w.status} />
                      </div>
                      <span data-tour={i === 0 ? 'switch' : undefined} className="flex">
                        <Switch
                          label={`${w.title} 서버 ${on ? '끄기' : '켜기'}`}
                          checked={on}
                          busy={moving}
                          disabled={!(can.includes('start') || can.includes('stop')) || props.busy === w.id}
                          onChange={() => props.onToggle(w)}
                        />
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </section>
      {props.detail && (
        <div
          className={cx(
            mobileOpen ? 'fixed inset-0 z-30 overflow-y-auto bg-zinc-50 p-4 dark:bg-zinc-950' : 'hidden',
            'lg:sticky lg:top-20 lg:block lg:bg-transparent lg:p-0 dark:lg:bg-transparent',
          )}
        >
          <WorkshopDetail key={props.detail.workshop.id} {...props.detail} onBack={() => setMobileOpen(false)} />
        </div>
      )}
    </div>
  );
}
