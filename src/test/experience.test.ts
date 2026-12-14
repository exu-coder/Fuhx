import { describe, it, expect } from 'vitest';
import { scrollVisibility } from '../lib/experience';
describe('category navigation hysteresis',()=>{
 it('hides only after sustained downward travel',()=>{expect(scrollVisibility(125,100,100,false).hidden).toBe(false);expect(scrollVisibility(150,125,100,false).hidden).toBe(true);});
 it('restores after deliberate upward travel',()=>{expect(scrollVisibility(140,150,150,true).hidden).toBe(true);expect(scrollVisibility(120,140,150,true).hidden).toBe(false);});
 it('always restores at the page top',()=>{expect(scrollVisibility(0,200,200,true).hidden).toBe(false);});
 it('reanchors on a direction reversal without flicker',()=>{expect(scrollVisibility(145,150,100,false)).toEqual({hidden:false,anchor:150});});
});
