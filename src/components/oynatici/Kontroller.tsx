import type { PlayerAction, PlayerState } from '@root101/cekirdek';
import { fill, type UiStrings } from '@/i18n/ui.ts';

export interface StepText {
  readonly id: string;
  readonly baslik: string;
  readonly metin: string;
}

interface Props {
  readonly player: PlayerState;
  readonly dispatch: (a: PlayerAction) => void;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
}

// Önceki, oynat ve sonraki düğmeleri, numaralı adım çubuğu ve sayaç.
export default function Kontroller({ player, dispatch, steps, ui }: Props) {
  return (
    <div className="kontroller">
      <button type="button" onClick={() => dispatch({ type: 'prev' })} aria-label={ui.previous} disabled={player.step === 0}>
        ←
      </button>
      <button type="button" className="oynat" onClick={() => dispatch({ type: 'toggle' })} aria-pressed={player.playing}>
        {player.playing ? ui.pause : ui.play}
      </button>
      <button type="button" onClick={() => dispatch({ type: 'next' })} aria-label={ui.next} disabled={player.step === steps.length - 1}>
        →
      </button>
      <ol className="adim-cubugu" aria-label={ui.steps}>
        {steps.map((s, i) => (
          <li key={s.id}>
            <button
              type="button"
              className={i < player.step ? 'gecildi' : undefined}
              aria-current={i === player.step ? 'step' : undefined}
              aria-label={`${i + 1}. ${s.baslik}`}
              onClick={() => dispatch({ type: 'goto', step: i })}
            >
              {i + 1}
            </button>
          </li>
        ))}
      </ol>
      <span className="sayac">{fill(ui.stepOf, { n: player.step + 1, total: steps.length })}</span>
    </div>
  );
}
