import { cx } from '../../shared/cx';
import { Spinner } from '../../shared/ui';
import { STATUS, type Status } from './status';

const TONE: Record<Status, { dot: string; badge: string }> = {
  DRAFT: {
    dot: 'bg-zinc-300 dark:bg-zinc-600',
    badge: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400',
  },
  PROVISIONING: { dot: 'bg-amber-500', badge: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400' },
  READY: { dot: 'bg-sky-500', badge: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-400' },
  STARTING: { dot: 'bg-amber-500', badge: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400' },
  OPEN: { dot: 'bg-emerald-500', badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400' },
  CLOSED: { dot: 'bg-zinc-400', badge: 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400' },
  DELETED: { dot: 'bg-zinc-300', badge: 'bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500' },
};

export function StatusDot({ status }: { status: Status }) {
  return (
    <span className="relative flex size-2 shrink-0">
      {status === 'OPEN' && (
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
      )}
      <span className={cx('relative inline-flex size-2 rounded-full', TONE[status].dot)} />
    </span>
  );
}

export function StatusBadge({ status }: { status: Status }) {
  const moving = status === 'PROVISIONING' || status === 'STARTING';
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium',
        TONE[status].badge,
      )}
    >
      {moving ? <Spinner className="size-2.5" /> : <StatusDot status={status} />}
      {STATUS[status].label}
    </span>
  );
}
