import type { ParamValue, TopicTexts } from '@/lib/kol.ts';
import { MEM_NARROW, MEM_WIDE, type MemTopicDef } from '@/lib/bellek.ts';
import { memSceneTexts } from '@/i18n/bellek-sahne.ts';
import BellekSahnesi, { MEM_PARTS } from '../sahneler/BellekSahnesi.tsx';
import KolOynatici, { type KolPlayerProps } from './KolOynatici.tsx';

export type BellekPlayerProps = KolPlayerProps;

// Bellek yönetimi konularının ortak oynatıcısı: iki kollu oynatıcıyı bellek sahnesiyle çağırır.
export default function BellekOynatici<P extends Record<string, ParamValue>>({
  def,
  texts,
  kind,
  ...props
}: BellekPlayerProps & { def: MemTopicDef<P>; texts: Readonly<Record<'tr' | 'en', TopicTexts>>; kind: string }) {
  const lang = props.ui.lang === 'en' ? 'en' : 'tr';
  return (
    <KolOynatici
      {...props}
      def={def}
      texts={texts}
      kind={kind}
      unit="bellek"
      partIds={MEM_PARTS}
      renderScene={(a) => (
        <BellekSahnesi
          frame={a.frame}
          fade={a.fade}
          selection={a.selection}
          title={props.sceneTitle}
          layout={a.narrow ? MEM_NARROW : MEM_WIDE}
          labels={memSceneTexts[lang]}
          foot={a.foot}
        />
      )}
    />
  );
}
