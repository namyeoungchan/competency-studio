import { api } from '../../shared/http';

export type ParticipantCode = { code: string; issuedAt: string; firstSeenAt: string | null };

export type UsageGroup = 'participant' | 'day' | 'app' | 'label' | 'model';

export type UsageRow = {
  key: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costKrw: number;
};

export type UsageSummary = { group: UsageGroup; budgetKrw: number; total: UsageRow; rows: UsageRow[] };

export const listCodes = (id: string) => api<ParticipantCode[]>('GET', `/api/workshops/${id}/codes`);
export const issueCodes = (id: string, count: number) =>
  api<ParticipantCode[]>('POST', `/api/workshops/${id}/codes`, { count });
export const usage = (id: string, group: UsageGroup) =>
  api<UsageSummary>('GET', `/api/workshops/${id}/usage?group=${group}`);
