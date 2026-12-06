export type Status = 'DRAFT' | 'PROVISIONING' | 'READY' | 'STARTING' | 'OPEN' | 'CLOSED' | 'DELETED';

export const STATUS: Record<Status, { label: string; tone: string; server: string }> = {
  DRAFT: { label: '등록됨', tone: 'muted', server: '없음' },
  PROVISIONING: { label: '서버 만드는 중', tone: 'warning', server: '첫 배포 중' },
  READY: { label: '대기', tone: 'muted', server: '꺼짐' },
  STARTING: { label: '켜는 중', tone: 'warning', server: '켜는 중' },
  OPEN: { label: '진행 중', tone: 'good', server: '켜짐' },
  CLOSED: { label: '종료', tone: 'serious', server: '꺼짐' },
  DELETED: { label: '삭제됨', tone: 'muted', server: '없음' },
};

export const FLOW: Status[] = ['DRAFT', 'PROVISIONING', 'READY', 'STARTING', 'OPEN', 'CLOSED'];

export type Action = 'provision' | 'start' | 'stop';

/** 지금 상태에서 운영자가 할 수 있는 동작. 서버 쪽 규칙(WorkshopStatus.next)과 같게 유지한다. */
export function actions(status: Status): Action[] {
  switch (status) {
    case 'DRAFT':
      return ['provision'];
    case 'READY':
    case 'CLOSED':
      return ['start', 'provision'];
    case 'STARTING':
    case 'OPEN':
      return ['stop'];
    default:
      return [];
  }
}

/** 상태가 바뀌는 중이면 화면을 자주 새로 고친다. */
export const transitional = (status: Status) => status === 'PROVISIONING' || status === 'STARTING';

export function nextAction(w: { status: Status; autoSchedule: boolean; startAt: string; endAt: string }): string {
  const fmt = (iso: string) => {
    const d = new Date(iso);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  if (w.status === 'PROVISIONING') return '첫 배포가 끝나면 자동으로 끔';
  if (w.status === 'STARTING') return 'health check 대기';
  if (!w.autoSchedule) return '수동';
  if (w.status === 'READY')
    return `${fmt(new Date(new Date(w.startAt).getTime() - 86_400_000).toISOString())} 자동 켜기`;
  if (w.status === 'OPEN') return `${fmt(new Date(new Date(w.endAt).getTime() + 3_600_000).toISOString())} 자동 끄기`;
  return '—';
}

/** 삭제할 수 있는 상태 (서버를 만드는 중·켜는 중·진행 중에는 못 지움). 서버 규칙 WorkshopStatus.next와 같게 유지한다. */
export const deletable = (status: Status) => status === 'DRAFT' || status === 'READY' || status === 'CLOSED';
