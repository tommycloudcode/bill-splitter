import { useCallback, useEffect, useRef } from 'react';

export function useSyncedTableScroll() {
  const elementsRef = useRef(new Set());
  const expectedScrollRef = useRef(new WeakMap());
  const pendingRef = useRef(null);
  const frameRef = useRef(0);
  const lastLeftRef = useRef(null);

  const scheduleSync = useCallback(() => {
    if (frameRef.current) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = 0;
      const pending = pendingRef.current;
      pendingRef.current = null;
      if (!pending) return;
      const { element: source, left } = pending;
      for (const target of elementsRef.current) {
        if (target === source) continue;
        if (Math.abs(target.scrollLeft - left) < 0.5) continue;
        target.scrollLeft = left;
        expectedScrollRef.current.set(target, target.scrollLeft);
      }
    });
  }, []);

  const handleScroll = useCallback((event) => {
    const element = event.currentTarget;
    const expected = expectedScrollRef.current.get(element);
    if (expected !== undefined && Math.abs(element.scrollLeft - expected) < 0.75) {
      expectedScrollRef.current.delete(element);
      return;
    }
    expectedScrollRef.current.delete(element);
    lastLeftRef.current = element.scrollLeft;
    pendingRef.current = { element, left: element.scrollLeft };
    scheduleSync();
  }, [scheduleSync]);

  const registerTableScroll = useCallback((element) => {
    if (!element || elementsRef.current.has(element)) return;
    elementsRef.current.add(element);
    element.addEventListener('scroll', handleScroll, { passive: true });
    if (lastLeftRef.current !== null && Math.abs(element.scrollLeft - lastLeftRef.current) >= 0.5) {
      element.scrollLeft = lastLeftRef.current;
      expectedScrollRef.current.set(element, element.scrollLeft);
    }
  }, [handleScroll]);

  const unregisterTableScroll = useCallback((element) => {
    if (!element) return;
    elementsRef.current.delete(element);
    element.removeEventListener('scroll', handleScroll);
    expectedScrollRef.current.delete(element);
  }, [handleScroll]);

  useEffect(() => () => {
    if (frameRef.current) cancelAnimationFrame(frameRef.current);
    for (const element of elementsRef.current) {
      element.removeEventListener('scroll', handleScroll);
    }
    elementsRef.current.clear();
  }, [handleScroll]);

  return { registerTableScroll, unregisterTableScroll };
}
