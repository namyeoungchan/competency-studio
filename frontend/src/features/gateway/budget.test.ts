import { describe, expect, it } from 'vitest';
import { budgetState } from './budget';

describe('budgetState', () => {
  it('blocks when no budget is set', () => {
    expect(budgetState(0, 0).tone).toBe('critical');
  });
  it('warns from 80% and blocks at 100%', () => {
    expect(budgetState(79, 100).tone).toBe('ok');
    expect(budgetState(80, 100).tone).toBe('warning');
    expect(budgetState(100, 100).tone).toBe('critical');
  });
});
