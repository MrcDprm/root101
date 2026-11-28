import type { Timeline } from '@root101/cekirdek';
import type { SceneSpec } from '@root101/cizim';
import type { FrameSpec } from './cerceve.ts';
import type { GeneratorId } from './hesap/index.ts';

// Her konunun ortak kısmı. Metinler aynı klasördeki tr.mdx ve en.mdx'tedir.
interface BaseTopic {
  readonly course: 'ag';
  readonly slug: string;
  // İçerik koleksiyonundaki metin dosyalarının yolu, dil eki olmadan.
  readonly textPath: string;
  // Önce bunları bil ve ilgili konular; ders kataloğundaki konu adları.
  readonly requires?: readonly string[];
  readonly related?: readonly string[];
}

// Masa sahnesinde cihazlarla anlatılan konu; adımlar elle yazılır.
export interface SceneTopic extends BaseTopic {
  readonly kind: 'masa';
  readonly scene: SceneSpec;
  readonly timeline: Timeline;
  // Adımlarda kabloda görünen çerçeveler; Wireshark paneli bunları gösterir.
  readonly frames?: Readonly<Record<string, FrameSpec>>;
  // Cihazların adresleri; bilgi kartında gösterilir. Adlar ve roller dil dosyalarındadır.
  readonly details?: Readonly<Record<string, { readonly ip?: string; readonly mac?: string }>>;
}

// Adımları algoritmanın kendisi üretir; kullanıcı girdiyi değiştirince adımlar yeniden üretilir.
export interface ComputedTopic extends BaseTopic {
  readonly kind: 'hesap';
  readonly generator: GeneratorId;
  // Sayfa açılınca kullanılan örnek girdi.
  readonly input: string;
}

export type NetworkTopic = SceneTopic | ComputedTopic;

export const defineTopic = <T extends NetworkTopic>(topic: T): T => topic;
