import type { Timeline } from '@root101/cekirdek';
import type { SceneSpec } from '@root101/cizim';
import type { FrameSpec } from './cerceve.ts';

// Bir konunun dilden bağımsız kısmı: sahne ve adımlar. Metinler aynı klasördeki tr.mdx ve en.mdx'tedir.
export interface NetworkTopic {
  readonly course: 'ag';
  readonly slug: string;
  // İçerik koleksiyonundaki metin dosyalarının yolu, dil eki olmadan.
  readonly textPath: string;
  readonly scene: SceneSpec;
  readonly timeline: Timeline;
  // Adımlarda kabloda görünen çerçeveler; Wireshark paneli bunları gösterir.
  readonly frames?: Readonly<Record<string, FrameSpec>>;
  // Önce bunları bil ve ilgili konular; ders kataloğundaki konu adları.
  readonly requires?: readonly string[];
  readonly related?: readonly string[];
  // Cihazların adresleri; bilgi kartında gösterilir. Adlar ve roller dil dosyalarındadır.
  readonly details?: Readonly<Record<string, { readonly ip?: string; readonly mac?: string }>>;
}

export const defineTopic = (topic: NetworkTopic): NetworkTopic => topic;
