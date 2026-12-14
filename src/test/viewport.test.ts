import { expect, it, vi } from 'vitest';
import { observeViewport } from '../lib/viewport';
it('shares one observer and releases all targets on cleanup', () => {
  const observe = vi.fn(), unobserve = vi.fn(), disconnect = vi.fn();
  let notify: IntersectionObserverCallback | undefined;
  const constructor = vi.fn(function (callback: IntersectionObserverCallback) {
    notify = callback;
    return { observe, unobserve, disconnect };
  });
  vi.stubGlobal('IntersectionObserver', constructor);
  const a = document.createElement('div'), b = document.createElement('div');
  const first = vi.fn(), second = vi.fn();
  const offA = observeViewport(a, first), offB = observeViewport(b, second);
  expect(constructor).toHaveBeenCalledTimes(1);
  expect(observe).toHaveBeenCalledTimes(2);
  const rect = a.getBoundingClientRect();
  notify?.([{ target: a, isIntersecting: true, boundingClientRect: rect, intersectionRatio: 1, intersectionRect: rect, rootBounds: null, time: 0 }], {} as IntersectionObserver);
  expect(first).toHaveBeenCalledWith(true);
  expect(second).not.toHaveBeenCalled();
  offA(); expect(disconnect).not.toHaveBeenCalled();
  offB(); expect(unobserve).toHaveBeenCalledTimes(2); expect(disconnect).toHaveBeenCalledTimes(1);
  vi.unstubAllGlobals();
});