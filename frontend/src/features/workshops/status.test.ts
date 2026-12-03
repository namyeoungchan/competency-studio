import { describe, expect, it } from 'vitest';
import { actions, nextAction, transitional } from './status';

describe('workshop status rules', () => {
  it('allows only valid actions per status', () => {
    expect(actions('DRAFT')).toEqual(['provision']);
    expect(actions('READY')).toEqual(['start', 'provision']);
    expect(actions('OPEN')).toEqual(['stop']);
    expect(actions('PROVISIONING')).toEqual([]);
  });
  it('marks transitional states for polling', () => {
    expect(transitional('STARTING')).toBe(true);
    expect(transitional('OPEN')).toBe(false);
  });
  it('describes the next automatic step', () => {
    const base = { startAt: '2027-01-15T00:00:00Z', endAt: '2027-01-16T09:00:00Z' };
    expect(nextAction({ ...base, status: 'READY', autoSchedule: false })).toBe('수동');
    expect(nextAction({ ...base, status: 'READY', autoSchedule: true })).toContain('자동 켜기');
    expect(nextAction({ ...base, status: 'OPEN', autoSchedule: true })).toContain('자동 끄기');
  });
});
