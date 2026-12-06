/**
 * 워크숍 서버 사양 안내. 요금은 Render 공개 요금표(2026-12 확인, 켜져 있는 시간만큼 초 단위 과금),
 * 인원은 컨테이너 앱(화면 제공 + 게이트웨이 중계) 기준 동시 접속 추정치다. 실측으로 바뀌면 여기만 고친다.
 */
export type PlanId = 'free' | 'starter' | 'standard' | 'pro';

export type Plan = { id: PlanId; label: string; spec: string; usdMonth: number; people: number; note: string };

export const PLANS: Plan[] = [
  {
    id: 'free',
    label: 'Free',
    spec: '0.1 CPU · 512MB',
    usdMonth: 0,
    people: 5,
    note: '테스트 전용 · 15분 쉬면 잠들고 깨는 데 약 1분',
  },
  { id: 'starter', label: 'Starter', spec: '0.5 CPU · 512MB', usdMonth: 7, people: 30, note: '소규모 워크숍' },
  { id: 'standard', label: 'Standard', spec: '1 CPU · 2GB', usdMonth: 25, people: 100, note: '일반 워크숍' },
  { id: 'pro', label: 'Pro', spec: '2 CPU · 4GB', usdMonth: 85, people: 300, note: '대규모 · 여러 반 동시' },
];

const HOURS_PER_MONTH = 730;
export const KRW_PER_USD = 1400;

export const planOf = (id: string) => PLANS.find((p) => p.id === id);

/** 인원에 맞는 가장 작은 유료 사양 (테스트 인원이면 Free). */
export function recommend(people: number): PlanId {
  if (people <= 5) return 'free';
  return PLANS.find((p) => p.id !== 'free' && p.people >= people)?.id ?? 'pro';
}

/** 서버가 켜져 있는 시간: 진행 시간 + (자동 일정이면 시작 24시간 전 켜기 + 종료 1시간 뒤 끄기). */
export function runningHours(startAt: string, endAt: string, autoSchedule: boolean) {
  const h = Math.max(0, (new Date(endAt).getTime() - new Date(startAt).getTime()) / 3_600_000);
  return h + (autoSchedule ? 25 : 1);
}

export function estimateUsd(plan: Plan, hours: number) {
  return (plan.usdMonth / HOURS_PER_MONTH) * hours;
}
