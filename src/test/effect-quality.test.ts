import { describe, expect, it } from 'vitest';
import { effectBudget, nextFramePressure } from '../lib/effect-quality';
describe('decorative rendering budgets', () => {
  it('bounds touch rendering without turning movement off', () => {
    expect(effectBudget({ coarse: true }, false, false)).toEqual({ fps: 30, dpr: 1, constrained: false });
  });
  it('uses a lower nonzero budget for limited devices and sustained pressure', () => {
    expect(effectBudget({ coarse: true, memory: 4 }, false, false).fps).toBe(20);
    expect(effectBudget({ coarse: false }, false, true)).toEqual({ fps: 20, dpr: 1, constrained: true });
    expect(effectBudget({ coarse: false, saveData: true }, false, false).constrained).toBe(true);
  });
  it('ignores initialization stalls and recovers from isolated slow frames', () => {
    expect(nextFramePressure(0, .8)).toBe(0);
    expect(nextFramePressure(0, .1)).toBe(1);
    expect(nextFramePressure(1, .016)).toBe(0);
    expect(nextFramePressure(11, .1)).toBe(12);
  });
});