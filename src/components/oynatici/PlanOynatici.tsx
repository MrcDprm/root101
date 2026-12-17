import type { ParamValue, PlanTopicDef, PlanTopicTexts } from '@/lib/planlama.ts';
import { PLAN_NARROW, PLAN_WIDE } from '@/lib/planlama.ts';
import { planSceneTexts } from '@/i18n/plan-sahne.ts';
import PlanSahnesi, { PLAN_PARTS } from '../sahneler/PlanSahnesi.tsx';
import KolOynatici, { type KolPlayerProps } from './KolOynatici.tsx';

export type PlanPlayerProps = KolPlayerProps;

// CPU planlama konularının ortak oynatıcısı: iki kollu oynatıcıyı planlama sahnesiyle çağırır.
export default function PlanOynatici<P extends Record<string, ParamValue>>({
  def,
  texts,
  kind,
  ...props
}: PlanPlayerProps & { def: PlanTopicDef<P>; texts: Readonly<Record<'tr' | 'en', PlanTopicTexts>>; kind: string }) {
  const lang = props.ui.lang === 'en' ? 'en' : 'tr';
  return (
    <KolOynatici
      {...props}
      def={def}
      texts={texts}
      kind={kind}
      unit="plan"
      partIds={PLAN_PARTS}
      renderScene={(a) => (
        <PlanSahnesi
          frame={a.frame}
          fade={a.fade}
          selection={a.selection}
          title={props.sceneTitle}
          layout={a.narrow ? PLAN_NARROW : PLAN_WIDE}
          labels={planSceneTexts[lang]}
          foot={a.foot}
        />
      )}
    />
  );
}
