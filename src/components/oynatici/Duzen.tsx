import type { PlayerAction, PlayerState } from '@root101/cekirdek';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import CozumluSoru from '@/components/konu/CozumluSoru.tsx';
import KendiniSina, { type QuizQuestion } from '@/components/konu/KendiniSina.tsx';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import { AdimCizgisi, AdimDugmeleri, OynatDugmesi, type StepText } from './Kontroller.tsx';

// Konu sayfasının sekmelerdeki ek içerikleri: sayfanın altında ayrı bölümler yerine, oynatıcının yanında sekme olarak durur.
export interface TopicLink {
  readonly name: string;
  readonly href?: string | undefined;
}

// Konunun üst bilgisi: ünite, sıra, başlık, terim ve künye. Sahnenin üstünde, orta sütunda durur.
export interface TopicHeading {
  readonly unit: string;
  readonly position: string;
  readonly title: string;
  readonly term?: string | undefined;
  readonly meaning?: string | undefined;
  readonly meta: readonly string[];
  readonly next?: TopicLink | undefined;
}

export interface TopicExtras {
  readonly heading: TopicHeading;
  readonly tanim: string;
  readonly onkosul: readonly TopicLink[];
  readonly cozumluSoru: { readonly soru: string; readonly adimlar: readonly string[]; readonly cevap: string };
  readonly sorular: readonly QuizQuestion[];
  readonly kaynaklar: readonly { readonly eser: string; readonly bolum?: string | undefined; readonly baslik: string }[];
  readonly ilgili: readonly TopicLink[];
}

export interface Tab {
  readonly id: string;
  readonly label: string;
  readonly node: ReactNode;
  // Bu adımda gösterecek bir şeyi yok; kullanıcı seçmediyse dolu olan ilk sekme açılır.
  readonly empty?: boolean;
}

// Telefon boyu: sekmeler altta bir şerittir, içerikleri dokununca açılan bir panelde görünür.
export function useCompact(): boolean {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 759px)');
    const update = () => setCompact(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return compact;
}

const linkList = (links: readonly TopicLink[]) => (
  <ul className="baglantilar">
    {links.map((l) => (
      <li key={l.name}>{l.href ? <a href={l.href}>{l.name}</a> : <span>{l.name}</span>}</li>
    ))}
  </ul>
);

export function extraTabs(extras: TopicExtras, ui: UiStrings): Tab[] {
  return [
    {
      id: 'cozumlu',
      label: ui.tabWorked,
      node: <CozumluSoru soru={extras.cozumluSoru.soru} adimlar={extras.cozumluSoru.adimlar} cevap={extras.cozumluSoru.cevap} ui={ui} />,
    },
    { id: 'sinav', label: ui.quizTitle, node: <KendiniSina sorular={extras.sorular} ui={ui} /> },
    {
      id: 'hakkinda',
      label: ui.aboutTab,
      node: (
        <div className="hakkinda">
          <p className="tanim">{extras.tanim}</p>
          {extras.onkosul.length > 0 && (
            <>
              <h3>{ui.prerequisites}</h3>
              {linkList(extras.onkosul)}
            </>
          )}
          <h3>{ui.bookTitle}</h3>
          <ul className="kaynaklar">
            {extras.kaynaklar.map((k) => (
              <li key={`${k.eser}-${k.bolum ?? ''}`}>
                {k.eser}, {k.bolum && `${ui.section} ${k.bolum}, `}
                <span lang="en">{k.baslik}</span>
              </li>
            ))}
          </ul>
          <h3>{ui.related}</h3>
          {linkList(extras.ilgili)}
          <p className="ipucu klavye">{ui.keyboardHint}</p>
        </div>
      ),
    },
  ];
}

interface Props {
  readonly rootRef: RefObject<HTMLElement | null>;
  readonly className: string;
  readonly label: string;
  readonly onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
  readonly scene: ReactNode;
  // Sahnede seçilen parçanın kartı; seçim yoksa ipucu yazısı.
  readonly card: ReactNode;
  // Adım kartında, adım metninin altında duran kısa not; örneğin kendi deneyin oynuyor, derse dön.
  readonly notice?: ReactNode;
  // Seçimin yapıldığı adım; aynı parça başka bir adımda yeniden seçilince değişir.
  readonly selectKey?: number;
  // Verilmişse bir sekmeye tıklanınca seçim kaldırılır; aynı parçaya bir kez tıklamak kartı yeniden açar.
  readonly onDismissCard?: () => void;
  // Seçili parçanın kimliği; telefonda kart, sahneyi ezmesin diye adım metninin yerini alır.
  readonly selectedId: string | null;
  readonly stepIndex: number;
  readonly step: { readonly baslik: string; readonly metin: string } | undefined;
  readonly player: PlayerState;
  readonly dispatch: (a: PlayerAction) => void;
  readonly steps: readonly StepText[];
  readonly heading: TopicHeading;
  readonly tabs: readonly Tab[];
  readonly ui: UiStrings;
  // Adım ya da geçiş ilerledikçe değişen anahtar; telefonda sahne o adımın odağına kaydırılır.
  readonly focusKey: string;
}

// Tek ekran düzeni. Ortada konunun başlığı, sahne ve altında adım çizgisi; sağda adım kartı ve sekmeler.
// Sahnede seçilen parçanın kartı sahnenin üstünde açılır, sağ sütundan yer almaz.
// Sayfa kaymaz; uzun bir sekme içeriği yalnızca kendi kutusunda kayar. Telefonda sekmeler alttan açılır.
export default function Duzen({ rootRef, className, label, onKeyDown, scene, card, notice, selectedId, selectKey, onDismissCard, stepIndex, step, player, dispatch, steps, heading, tabs, ui, focusKey }: Props) {
  // Telefonda kart yalnızca seçimin yapıldığı adımda görünür; adım değişince yeni adımın metni gelir.
  const [cardStep, setCardStep] = useState(-1);
  // Seçim değişince, ya da aynı parça başka bir adımda yeniden seçilince selectKey değişir, kart o adımda açılır.
  // Bu güncelleme efektte değil render sırasında yapılır; React'in önceki değeri saklama kalıbı, ikinci bir render gerektirmez.
  const [seen, setSeen] = useState({ id: selectedId, key: selectKey });
  if (seen.id !== selectedId || seen.key !== selectKey) {
    setSeen({ id: selectedId, key: selectKey });
    if (selectedId) setCardStep(stepIndex);
  }
  const selected = !!selectedId && cardStep === stepIndex;
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const id = useId();
  const compact = useCompact();
  const [active, setActive] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  // Kullanıcı bir sekme seçtiyse o kalır; seçmediyse o adımda içi dolu olan ilk sekme açılır.
  const current = tabs.find((t) => t.id === active) ?? tabs.find((t) => !t.empty) ?? tabs[0];

  // Masaüstünde seçilen parçanın kartı sekme kartında, sekme içeriğinin yerinde açılır.
  // Bir sekmeye tıklanınca kart o seçim için kapanır; başka bir parça seçilince yeniden açılır.
  const [dismissed, setDismissed] = useState<string | null>(null);
  const inspecting = !compact && !!selectedId && selectedId !== dismissed;

  const choose = (tab: string) => {
    if (onDismissCard && selectedId) onDismissCard();
    else setDismissed(selectedId);
    if (compact && sheetOpen && tab === current?.id) {
      setSheetOpen(false);
      return;
    }
    setActive(tab);
    setSheetOpen(true);
  };
  // Sekmeler arasında ok tuşlarıyla gezinilir; sahnedeki adım kısayolları sekme şeridinde çalışmaz.
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.stopPropagation();
    e.preventDefault();
    const i = tabs.findIndex((t) => t.id === current?.id);
    const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    if (next) {
      setActive(next.id);
      document.getElementById(`${id}-sekme-${next.id}`)?.focus();
    }
  };
  const showPanel = !compact || sheetOpen;

  const tablist = (
    <div className="sekmeler" role="tablist" aria-label={ui.tabsLabel} onKeyDown={onTabKey}>
      {tabs.map((t) => (
        <button
          key={t.id}
          id={`${id}-sekme-${t.id}`}
          type="button"
          role="tab"
          aria-selected={t.id === current?.id && showPanel && !inspecting}
          aria-controls={`${id}-icerik-${t.id}`}
          tabIndex={t.id === current?.id ? 0 : -1}
          onClick={() => choose(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );

  // Telefonda sahne gerçek boyunda çizilir ve sığmazsa kendi kutusunda kayar. Kullanıcı kaydırmasın diye
  // her adımda o adımın odağı, sahnede data-odak ile işaretli parça, kutunun ortasına getirilir.
  useEffect(() => {
    const box = sceneRef.current;
    const target = box?.querySelector('[data-odak]');
    if (!box || !target || box.scrollHeight <= box.clientHeight + 1) return;
    const b = box.getBoundingClientRect();
    const r = target.getBoundingClientRect();
    const top = box.scrollTop + (r.top - b.top) - (b.height - r.height) / 2;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollTo({ top: Math.max(0, top), behavior: reduced ? 'auto' : 'smooth' });
  }, [compact, focusKey]);

  const buttons = <AdimDugmeleri player={player} dispatch={dispatch} steps={steps} ui={ui} nextTopic={heading.next} short={compact} />;
  // Seçim ipucu masaüstünde adım çizgisinin başlık satırında durur; sahneyi ve sağ sütunu daraltmaz.
  // Masaüstünde oynat düğmesi adım çizgisinin solunda durur; sahnenin hiçbir köşesini kapatmaz.
  const timeline = (
    <AdimCizgisi
      player={player}
      dispatch={dispatch}
      steps={steps}
      ui={ui}
      labels={!compact}
      hint={!compact && !selectedId ? card : null}
      play={compact ? null : <OynatDugmesi player={player} dispatch={dispatch} ui={ui} />}
    />
  );
  const panels = tabs.map((t) => (
    <div
      key={t.id}
      id={`${id}-icerik-${t.id}`}
      role="tabpanel"
      aria-labelledby={`${id}-sekme-${t.id}`}
      className="sekme-icerigi"
      hidden={!showPanel || inspecting || t.id !== current?.id}
      tabIndex={0}
    >
      {t.node}
    </div>
  ));

  return (
    <section ref={rootRef} className={`${className} ekran-oynatici`} tabIndex={0} onKeyDown={onKeyDown} aria-label={label}>
      <div className="orta">
        <header className="konu-ust">
          <div className="konu-ust-metin">
            <p className="konum">
              {heading.unit} <span aria-hidden="true">/</span> {heading.position}
            </p>
            <h1>{heading.title}</h1>
            {heading.term && (
              <p className="terim">
                <span lang="en">{heading.term}</span>
                {heading.meaning && `, ${heading.meaning}`}
              </p>
            )}
          </div>
          <ul className="kunye">
            {heading.meta.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </header>
        <div ref={sceneRef} className="ekran-sahne" tabIndex={compact ? 0 : undefined} role={compact ? 'region' : undefined} aria-label={compact ? label : undefined}>
          {scene}
        </div>
        {!compact && timeline}
      </div>
      <div className="ekran-yan">
        <div className="adim-karti">
          <p className="sayac">{fill(ui.stepOf, { n: stepIndex + 1, total: steps.length })}</p>
          {compact && selected ? (
            <div className="kart-yeri">{card}</div>
          ) : (
            // Telefonda uzun adım metni kendi kutusunda kayar; klavyeyle de kaydırılabilsin diye kutu yalnızca orada odaklanabilir.
            <div className="aciklama" aria-live="polite" tabIndex={compact ? 0 : undefined}>
              <h2>{step?.baslik}</h2>
              <p>{step?.metin}</p>
            </div>
          )}
          {notice}
          {buttons}
          {compact && timeline}
        </div>
        <div className="sekme-karti">
          {!(compact && sheetOpen) && tablist}
          <div className={compact ? `sekme-icerikleri sayfa-alti${sheetOpen ? ' acik' : ''}` : 'sekme-icerikleri'}>
            {/* Telefonda panel açıkken sekme şeridi panelin üstüne taşınır; sekmeler arasında doğrudan geçilir. */}
            {compact && sheetOpen && (
              <div className="sayfa-alti-baslik">
                {tablist}
                <button type="button" className="kapat" onClick={() => setSheetOpen(false)} aria-label={ui.closeTab}>
                  ×
                </button>
              </div>
            )}
            {inspecting && <div className="secim-alani">{card}</div>}
            {panels}
          </div>
        </div>
      </div>
    </section>
  );
}
