import { clamp01 } from './tween.ts';

// Oynatıcının durumu. progress, step adımına geçişin ne kadarının oynadığını gösterir.
export interface PlayerState {
  readonly step: number;
  readonly progress: number;
  readonly playing: boolean;
  // Geçiş bittikten sonra bir sonraki adıma geçmeden önce beklenen süre.
  readonly held: number;
}

export interface PlayerConfig {
  readonly stepCount: number;
  // Her adımın geçiş süresi, milisaniye.
  readonly durations: readonly number[];
  // Kendiliğinden oynarken adımlar arası bekleme.
  readonly holdMs: number;
  // Hareketi azaltma açıkken geçişler animasyonsuz olur.
  readonly instant: boolean;
}

export type PlayerAction =
  | { readonly type: 'play' }
  | { readonly type: 'pause' }
  | { readonly type: 'toggle' }
  | { readonly type: 'next' }
  | { readonly type: 'prev' }
  | { readonly type: 'goto'; readonly step: number }
  | { readonly type: 'tick'; readonly ms: number };

export const DEFAULT_DURATION = 900;

// Sayfa açılınca birinci adım durur halde ve tamamlanmış görünür; kendiliğinden oynamaz.
export function initialPlayer(): PlayerState {
  return { step: 0, progress: 1, playing: false, held: 0 };
}

const lastStep = (c: PlayerConfig) => Math.max(0, c.stepCount - 1);
const clampStep = (n: number, c: PlayerConfig) =>
  Number.isFinite(n) ? Math.min(lastStep(c), Math.max(0, Math.trunc(n))) : 0;

function enter(step: number, c: PlayerConfig, playing: boolean): PlayerState {
  return { step, progress: c.instant ? 1 : 0, playing, held: 0 };
}

export function playerReducer(s: PlayerState, a: PlayerAction, c: PlayerConfig): PlayerState {
  switch (a.type) {
    case 'play': {
      const finished = s.step === lastStep(c) && s.progress >= 1;
      return finished ? enter(0, c, true) : { ...s, playing: true };
    }
    case 'pause':
      return { ...s, playing: false };
    case 'toggle':
      return playerReducer(s, { type: s.playing ? 'pause' : 'play' }, c);
    case 'next':
      return s.step >= lastStep(c) ? { ...s, progress: 1 } : enter(s.step + 1, c, s.playing);
    case 'prev':
      // Geri gitmek animasyonsuzdur: önceki adımın sonucu hemen görünür.
      return { step: clampStep(s.step - 1, c), progress: 1, playing: false, held: 0 };
    case 'goto':
      return { step: clampStep(a.step, c), progress: 1, playing: false, held: 0 };
    case 'tick': {
      if (!(a.ms > 0)) return s;
      if (s.progress < 1) {
        const duration = c.instant ? 0 : (c.durations[s.step] ?? DEFAULT_DURATION);
        const progress = duration <= 0 ? 1 : clamp01(s.progress + a.ms / duration);
        return { ...s, progress };
      }
      if (!s.playing) return s;
      if (s.step >= lastStep(c)) return { ...s, playing: false, held: 0 };
      const held = s.held + a.ms;
      return held >= c.holdMs ? enter(s.step + 1, c, true) : { ...s, held };
    }
  }
}

// Oynatıcının klavye kısayolları: sağ ok sonraki adım, sol ok önceki adım, boşluk oynat ya da durdur.
// Kısayol değilse null döner; tarayıcının o tuşla yaptığı iş engellenmez.
export function keyAction(key: string): PlayerAction | null {
  if (key === 'ArrowRight') return { type: 'next' };
  if (key === 'ArrowLeft') return { type: 'prev' };
  if (key === ' ') return { type: 'toggle' };
  return null;
}
