import { api } from '../../shared/http';
import type { Status } from './status';

export type Workshop = {
  id: string;
  customer: string;
  title: string;
  startAt: string;
  endAt: string;
  participantsPlanned: number;
  budgetKrw: number;
  plan: string;
  status: Status;
  autoSchedule: boolean;
  renderServiceId: string | null;
  renderUrl: string | null;
  appVersionId: number | null;
  subdomain: string | null;
  domainStatus: 'PENDING' | 'VERIFIED' | 'FAILED' | null;
  domainNote: string | null;
  updatedAt: string;
};

export type WorkshopEvent = {
  id: number;
  workshopId: string;
  at: string;
  actor: string;
  action: string;
  fromStatus: string | null;
  toStatus: string | null;
  reason: string | null;
  result: string;
};

export type NewWorkshop = Omit<
  Workshop,
  | 'status'
  | 'renderServiceId'
  | 'renderUrl'
  | 'appVersionId'
  | 'subdomain'
  | 'domainStatus'
  | 'domainNote'
  | 'updatedAt'
>;

const key = () => ({ 'Idempotency-Key': crypto.randomUUID() });

export const listWorkshops = () => api<Workshop[]>('GET', '/api/workshops');
export const createWorkshop = (w: NewWorkshop) => api<Workshop>('POST', '/api/workshops', w);
export const setAutoSchedule = (id: string, autoSchedule: boolean) =>
  api<Workshop>('PATCH', `/api/workshops/${id}`, { autoSchedule });
export const provision = (id: string) => api<Workshop>('POST', `/api/workshops/${id}/provision`, undefined, key());
export const start = (id: string) => api<Workshop>('POST', `/api/workshops/${id}/start`, undefined, key());
export const stop = (id: string, reason: string) =>
  api<Workshop>('POST', `/api/workshops/${id}/stop`, { reason }, key());
export const assignApp = (id: string, appVersionId: number) =>
  api<Workshop>('POST', `/api/workshops/${id}/app`, { appVersionId });
export const setDomain = (id: string, subdomain: string) =>
  api<Workshop>('PUT', `/api/workshops/${id}/domain`, { subdomain });
export type DnsStatus = { ready: boolean; source: 'env' | 'saved' | 'auto' | null; error: string | null };
export type Settings = { baseDomain: string; dnsConfigured: boolean; dns?: DnsStatus };
export const saveZone = (hostedZoneId: string) =>
  api<{ dns: DnsStatus; retried: number }>('PUT', '/api/settings/dns', { hostedZoneId });
export const retryDomain = (id: string) => api<Workshop>('POST', `/api/workshops/${id}/domain/retry`);
export const settings = () => api<Settings>('GET', '/api/settings');
export const deleteWorkshop = (id: string, confirmId: string, reason: string) =>
  api<Workshop>('DELETE', `/api/workshops/${id}`, { confirmId, reason });
export type Leftover = { name: string; target: string; workshopId: string; createdAt: string };
export const dnsLeftovers = () => api<Leftover[]>('GET', '/api/dns/leftovers');
export const workshopEvents = (id: string) => api<WorkshopEvent[]>('GET', `/api/workshops/${id}/events`);
