import { useEffect, useState } from 'react';
import { NARROW_WIDTH } from '@/lib/odak.ts';

// Oynatıcı mantığı çekirdektedir; burada yalnızca bu sitenin dar ekran ölçüsü var.
export { usePrefersReducedMotion, useStepPlayer } from '@root101/cekirdek/react';

// Oynatıcı dar bir alana sığıyorsa, örneğin telefonda.
export function useNarrow(ref: { current: HTMLElement | null }): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setNarrow((entry?.contentRect.width ?? Infinity) < NARROW_WIDTH));
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return narrow;
}
