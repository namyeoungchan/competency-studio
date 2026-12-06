/** 예산 사용률과 상태. 80%부터 주의, 100%면 AI 호출이 막힌다. */
export function budgetState(
  spent: number,
  budget: number,
): { ratio: number; tone: 'ok' | 'warning' | 'critical'; label: string } {
  if (budget <= 0) return { ratio: 0, tone: 'critical', label: '예산 미설정 — AI 호출 차단' };
  const ratio = spent / budget;
  if (ratio >= 1) return { ratio, tone: 'critical', label: '예산 소진 — AI 호출 차단' };
  if (ratio >= 0.8) return { ratio, tone: 'warning', label: '80% 넘음' };
  return { ratio, tone: 'ok', label: '정상' };
}

export const krw = (n: number) => n.toLocaleString('ko-KR', { maximumFractionDigits: 1 });
