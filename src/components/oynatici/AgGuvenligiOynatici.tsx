import type { ParamValue, TopicTexts } from '@/lib/kol.ts';
import { MEM_NARROW, MEM_WIDE, type MemTopicDef } from '@/lib/bellek.ts';
import { agGuvenligiSceneTexts } from '@/i18n/ag-guvenligi-sahne.ts';
import BellekSahnesi, { MEM_PARTS } from '../sahneler/BellekSahnesi.tsx';
import KolOynatici, { type KolPlayerProps } from './KolOynatici.tsx';

export type AgGuvenligiPlayerProps = KolPlayerProps;

// Ağ güvenliği konularının ortak oynatıcısı: iki kollu oynatıcıyı bellek ünitesinin dört kutulu sahnesiyle ve ağ
// güvenliği yazılarıyla çağırır.
export default function AgGuvenligiOynatici<P extends Record<string, ParamValue>>({
  def,
  texts,
  kind,
  ...props
}: AgGuvenligiPlayerProps & { def: MemTopicDef<P>; texts: Readonly<Record<'tr' | 'en', TopicTexts>>; kind: string }) {
  const lang = props.ui.lang === 'en' ? 'en' : 'tr';
  return (
    <KolOynatici
      {...props}
      def={def}
      texts={texts}
      kind={kind}
      unit="ag-guvenligi"
      partIds={MEM_PARTS}
      renderScene={(a) => (
        <BellekSahnesi
          frame={a.frame}
          fade={a.fade}
          selection={a.selection}
          title={props.sceneTitle}
          layout={a.narrow ? MEM_NARROW : MEM_WIDE}
          labels={agGuvenligiSceneTexts[lang]}
          foot={a.foot}
        />
      )}
    />
  );
}
