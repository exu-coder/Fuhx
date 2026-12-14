/** One browser-only observer shared by reveal and motion consumers. */
const targets = new Map<Element, Set<(visible: boolean) => void>>();
let observer: IntersectionObserver | undefined;
export function observeViewport(element: Element, callback: (visible: boolean) => void) {
  if (typeof IntersectionObserver === 'undefined') { callback(true); return () => {}; }
  if (!observer) observer = new IntersectionObserver(entries => {
    entries.forEach(entry => targets.get(entry.target)?.forEach(fn => fn(entry.isIntersecting)));
  }, { threshold: .01 });
  let callbacks = targets.get(element);
  if (!callbacks) { callbacks = new Set(); targets.set(element, callbacks); observer.observe(element); }
  callbacks.add(callback);
  return () => {
    callbacks.delete(callback);
    if (!callbacks.size) { observer?.unobserve(element); targets.delete(element); }
    if (!targets.size) { observer?.disconnect(); observer = undefined; }
  };
}