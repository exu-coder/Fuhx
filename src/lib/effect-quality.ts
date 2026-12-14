export type EffectCapabilities = { coarse: boolean; memory?: number | undefined; cores?: number | undefined; saveData?: boolean | undefined };
export function effectBudget(capabilities: EffectCapabilities, lite: boolean, pressured: boolean) {
  const constrained = lite || pressured || capabilities.saveData === true ||
    (capabilities.memory !== undefined && capabilities.memory <= 4) ||
    (capabilities.cores !== undefined && capabilities.cores <= 4);
  return { fps: constrained ? 20 : capabilities.coarse ? 30 : 60, dpr: constrained || capabilities.coarse ? 1 : 1.35, constrained };
}
/** Ignore initialization stalls; sustained slow frames can only lower quality. */
export function nextFramePressure(previous: number, interval: number) {
  return interval > .085 && interval < .5 ? Math.min(12, previous + 1) : Math.max(0, previous - 1);
}