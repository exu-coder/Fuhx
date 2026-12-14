import { describe, expect, it } from 'vitest';
import { scrollDepth } from '../lib/motion';
describe('decorative scroll depth',()=>{
 it('starts at zero and never exceeds its bounded range',()=>{expect(scrollDepth(0)).toBe(0);expect(scrollDepth(-40)).toBe(0);expect(scrollDepth(100000)).toBeLessThanOrEqual(1);});
 it('reverses continuously on upward scroll',()=>{expect(scrollDepth(900)).toBeGreaterThan(scrollDepth(450));expect(scrollDepth(1801)-scrollDepth(1800)).toBeLessThan(.001);});
});