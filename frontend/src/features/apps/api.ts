import { api, upload } from '../../shared/http';

export type AppStatus = 'CHECK_FAILED' | 'COMMITTED' | 'BUILDING' | 'BUILD_FAILED' | 'BUILT' | 'APPROVED' | 'REJECTED';

export type AppVersion = {
  id: number;
  appId: string;
  version: string;
  kind: string;
  status: AppStatus;
  uploadedBy: string;
  uploadedAt: string;
  sha256: string;
  sizeBytes: number;
  fileCount: number;
  checkReport: string;
  repoPath: string | null;
  commitSha: string | null;
  workflowUrl: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
};

export type AppEvent = { id: number; at: string; actor: string; action: string; result: string };

export const listApps = () => api<AppVersion[]>('GET', '/api/apps');
export const reviewItems = () => api<string[]>('GET', '/api/apps/review-items');
export const uploadApp = (file: File) => upload<AppVersion>('/api/apps', file);
export const appEvents = (id: number) => api<AppEvent[]>('GET', `/api/apps/${id}/events`);
export const reviewApp = (id: number, approve: boolean, checklist: boolean[], note: string) =>
  api<AppVersion>('POST', `/api/apps/${id}/review`, { approve, checklist, note });
