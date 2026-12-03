import { describe, expect, it } from 'vitest';
import { building, stage } from './stages';

describe('app stages', () => {
  it('maps statuses to pipeline positions', () => {
    expect(stage('CHECK_FAILED')).toMatchObject({ at: 0, failed: true });
    expect(stage('BUILDING')).toMatchObject({ at: 2, failed: false });
    expect(stage('APPROVED')).toMatchObject({ at: 4, failed: false });
  });
  it('polls only while building', () => {
    expect(building('COMMITTED')).toBe(true);
    expect(building('BUILT')).toBe(false);
  });
});
