import { describe, expect, it } from 'vitest';
import { PLANS, estimateUsd, recommend, runningHours } from './plans';

describe('plans', () => {
  it('recommends the smallest plan that fits', () => {
    expect(recommend(3)).toBe('free');
    expect(recommend(20)).toBe('starter');
    expect(recommend(31)).toBe('standard');
    expect(recommend(250)).toBe('pro');
    expect(recommend(1000)).toBe('pro');
  });
  it('estimates cost from running hours', () => {
    const hours = runningHours('2027-01-15T00:00:00Z', '2027-01-15T09:00:00Z', true);
    expect(hours).toBe(34);
    const standard = PLANS.find((p) => p.id === 'standard');
    expect(standard && estimateUsd(standard, 730)).toBeCloseTo(25);
  });
});
