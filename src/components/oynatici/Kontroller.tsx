import type { PlayerAction, PlayerState } from '@root101/cekirdek';
import { useEffect, useRef, useState } from 'react';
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

// Adım kartının düğmeleri: geri, oynat ve sıradaki adımın adıyla ileri.
// Son adımda ileri düğmesinin yerini, yazılmışsa sıradaki konunun bağlantısı alır.
// Oynat düğmesi masaüstünde sahnenin köşesinde ayrıca durur; burada yalnızca telefonda görünür.
export function OynatDugmesi({ player, dispatch, ui }: Pick<Props, 'player' | 'dispatch' | 'ui'>) {
  return (
    <button type="button" className="oynat" onClick={() => dispatch({ type: 'toggle' })} aria-pressed={player.playing}>
      {player.playing ? ui.pause : ui.play}
    </button>
  );
}

// Telefonda yer dar olduğu için ileri düğmesinde sıradaki adımın adı yazmaz.
export function AdimDugmeleri({
  player,
  dispatch,
  steps,
  ui,
  nextTopic,
  short = false,
}: Props & { readonly nextTopic?: { readonly name: string; readonly href?: string | undefined } | undefined; readonly short?: boolean }) {
  const last = player.step === steps.length - 1;
  const next = steps[player.step + 1];
  return (
    <div className="kontroller">
      <button type="button" className="geri" onClick={() => dispatch({ type: 'prev' })} disabled={player.step === 0}>
        <span aria-hidden="true">←</span> {ui.back}
      </button>
      {short && <OynatDugmesi player={player} dispatch={dispatch} ui={ui} />}
      {last && nextTopic?.href ? (
        <a className="ileri" href={nextTopic.href}>
          <span>{fill(ui.nextTopicNamed, { name: nextTopic.name })}</span> <span aria-hidden="true">→</span>
        </a>
      ) : (
        <button type="button" className="ileri" onClick={() => dispatch({ type: 'next' })} disabled={last}>
          <span>{next && !short ? fill(ui.nextNamed, { name: next.baslik }) : ui.next}</span> <span aria-hidden="true">→</span>
        </button>
      )}
    </div>
  );
}

// Sahnenin altındaki adım çizgisi: numaralı noktalar ve altında tek satır adım adı.
// Adlar noktaların altına sığmadığı için kısaltılmaz; fare ya da klavye odağı hangi noktadaysa onun
// tam adı, hiçbiri değilse sıradaki adımın adı şeridin altındaki satırda yazar.
export function AdimCizgisi({
  player,
  dispatch,
  steps,
  ui,
  labels = true,
  hint = null,
  play = null,
}: Props & { readonly labels?: boolean; readonly hint?: React.ReactNode; readonly play?: React.ReactNode }) {
  // Şerit yana kayıyorsa o anki adım görünür alana getirilir; sayfa kaydırılmaz, yalnızca şerit kayar.
  const listRef = useRef<HTMLOListElement | null>(null);
  useEffect(() => {
    const list = listRef.current;
    const item = list?.children[player.step] as HTMLElement | undefined;
    if (!list || !item || list.scrollWidth <= list.clientWidth) return;
    const left = item.offsetLeft - list.offsetLeft;
    if (left < list.scrollLeft || left + item.offsetWidth > list.scrollLeft + list.clientWidth) {
      list.scrollLeft = Math.max(0, left - (list.clientWidth - item.offsetWidth) / 2);
    }
  }, [player.step, steps.length]);
  // Fare ya da klavye odağının üzerinde durduğu adım ve o an hangi adımda olunduğu. Adım değişince, örneğin
  // ok tuşuyla ilerleyince ya da adım listesi kısalınca, eski işaret geçersiz sayılır ve sıradaki adım yazar.
  const [pointer, setPointer] = useState<{ readonly index: number; readonly at: number } | null>(null);
  const pointed = pointer && pointer.at === player.step && pointer.index < steps.length ? pointer.index : null;
  const point = (index: number | null) => setPointer(index === null ? null : { index, at: player.step });
  const shown = pointed ?? (player.step + 1 < steps.length ? player.step + 1 : player.step);
  const shownStep = steps[shown];
  const preview = shownStep
    ? pointed === null && shown > player.step
      ? fill(ui.nextNamed, { name: `${shown + 1}. ${shownStep.baslik}` })
      : `${shown + 1}. ${shownStep.baslik}`
    : null;
  return (
    <div className="adim-seridi">
      {labels && (
        <div className="serit-baslik">
          <span>{ui.stepsInTopic}</span>
          {hint && <span className="serit-ipucu">{hint}</span>}
          <span className="sayac-kucuk">{fill(ui.stepOf, { n: player.step + 1, total: steps.length })}</span>
        </div>
      )}
      <div className="serit-govde">
        {play}
      <ol
        ref={listRef}
        className="adim-cubugu"
        aria-label={ui.steps}
        style={{ '--adim-sayisi': steps.length } as React.CSSProperties}
        onMouseLeave={() => point(null)}
      >
        {steps.map((s, i) => (
          <li key={s.id} className={i < player.step ? 'gecildi' : i === player.step ? 'simdiki' : undefined}>
            <button
              type="button"
              className={i < player.step ? 'gecildi' : undefined}
              aria-current={i === player.step ? 'step' : undefined}
              aria-label={`${i + 1}. ${s.baslik}`}
              onClick={() => dispatch({ type: 'goto', step: i })}
              onMouseEnter={() => point(i)}
              onFocus={() => point(i)}
              onBlur={() => point(null)}
            >
              {i + 1}
            </button>
          </li>
        ))}
      </ol>
      </div>
      {/* Düğmelerin erişilebilir adı zaten tam adı taşır; bu satır yalnızca gözle okunur. */}
      {labels && preview && (
        <p className="adim-onizleme" aria-hidden="true">
          {preview}
        </p>
      )}
    </div>
  );
}
