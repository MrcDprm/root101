import type { ParamValue, TopicTexts } from '@/lib/kol.ts';
import { MEM_NARROW, MEM_WIDE, type MemTopicDef } from '@/lib/bellek.ts';
import { saldiriSceneTexts } from '@/i18n/saldiri-sahne.ts';
import BellekSahnesi, { MEM_PARTS } from '../sahneler/BellekSahnesi.tsx';
import KolOynatici, { type KolPlayerProps } from './KolOynatici.tsx';

export type SaldiriPlayerProps = KolPlayerProps;

// Saldırılar ve savunma konularının ortak oynatıcısı: iki kollu oynatıcıyı bellek ünitesinin dört kutulu sahnesiyle ve saldırı
// yazılarıyla çağırır.
export default function SaldiriOynatici<P extends Record<string, ParamValue>>({
  def,
  texts,
  kind,
  ...props
}: SaldiriPlayerProps & { def: MemTopicDef<P>; texts: Readonly<Record<'tr' | 'en', TopicTexts>>; kind: string }) {
  const lang = props.ui.lang === 'en' ? 'en' : 'tr';
  return (
    <KolOynatici
      {...props}
      def={def}
      texts={texts}
      kind={kind}
      unit="saldiri"
      partIds={MEM_PARTS}
      renderScene={(a) => (
        <BellekSahnesi
          frame={a.frame}
          fade={a.fade}
          selection={a.selection}
          title={props.sceneTitle}
          layout={a.narrow ? MEM_NARROW : MEM_WIDE}
          labels={saldiriSceneTexts[lang]}
          foot={a.foot}
        />
      )}
    />
  );
}
