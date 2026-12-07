import type { Timeline } from '@root101/cekirdek';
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

// Telefonda ayar kartının anahtarı. Yeni deney kurulunca oynatıcı deneyin adımına bir efektte geçer; anahtar, oynatıcı
// o adıma vardığı render'da artar ki kart yeni adımda açık kalsın. Derse dönüşte anahtar değişmez. Güncelleme efektte
// değil render sırasında yapılır, Duzen'deki önceki değeri saklama kalıbı gibi.
export function useCardKey(timeline: Timeline, experiment: boolean, step: number, target: number | undefined): number {
  const [card, setCard] = useState({ key: 0, timeline });
  if (card.timeline !== timeline) {
    if (!experiment) setCard({ key: card.key, timeline });
    else if (step === target) setCard({ key: card.key + 1, timeline });
  }
  return card.key;
}
