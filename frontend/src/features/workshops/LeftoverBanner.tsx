import { AlertIcon } from '../../shared/icons';
import { CopyButton } from '../../shared/ui';
import type { Leftover } from './api';

/** 대시보드는 DNS를 지우지 않는다. DNS 관리자가 Route 53에서 지워야 할 CNAME을 보여 준다. */
export function LeftoverBanner({ items }: { items: Leftover[] }) {
  if (!items.length) return null;
  return (
    <details className="rounded-2xl bg-amber-50 p-4 text-sm ring-1 ring-amber-200 dark:bg-amber-500/10 dark:ring-amber-500/20">
      <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-amber-800 dark:text-amber-300">
        <AlertIcon />
        DNS 정리 필요 {items.length}건
        <span className="ml-auto text-xs font-normal text-amber-700/80 dark:text-amber-300/70">펼치기</span>
      </summary>
      <p className="mt-2 text-[13px] text-amber-900/80 dark:text-amber-200/80">
        대시보드는 DNS 레코드를 지우지 않습니다. DNS 관리자가 Route 53에서 아래 CNAME을 지우면, 대시보드가 1분 안에
        확인하고 주소 보호를 위해 꺼 두었던 서버를 정리합니다.
      </p>
      <ul className="mt-3 grid gap-1.5">
        {items.map((l) => (
          <li key={l.name} className="flex items-center gap-2 rounded-lg bg-white/70 px-3 py-2 dark:bg-zinc-900/60">
            <code className="min-w-0 flex-1 truncate font-mono text-xs">
              {l.name} <span className="text-zinc-400">CNAME →</span> {l.target}
            </code>
            <span className="hidden text-xs text-zinc-500 sm:inline">{l.workshopId}</span>
            <CopyButton value={l.name} label="이름 복사" />
          </li>
        ))}
      </ul>
    </details>
  );
}
