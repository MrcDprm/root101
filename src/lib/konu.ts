import type { Timeline } from '@root101/cekirdek';
import type { SceneSpec } from '@root101/cizim';

// Bir konunun dilden bağımsız kısmı: sahne ve adımlar. Metinler aynı klasördeki tr.mdx ve en.mdx'tedir.
export interface NetworkTopic {
  readonly course: 'ag';
  readonly slug: string;
  // İçerik koleksiyonundaki metin dosyalarının yolu, dil eki olmadan.
  readonly textPath: string;
  readonly scene: SceneSpec;
  readonly timeline: Timeline;
}

export const defineTopic = (topic: NetworkTopic): NetworkTopic => topic;
