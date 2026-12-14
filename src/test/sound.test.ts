import { expect, it, vi } from 'vitest';
import { setSoundEnabled, soundEnabled } from '../lib/sound';
it('retains the sound setting when browser storage is unavailable', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  setSoundEnabled(false); expect(soundEnabled()).toBe(false);
  setSoundEnabled(true); expect(soundEnabled()).toBe(true);
  vi.restoreAllMocks();
});