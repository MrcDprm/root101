import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { kiplerLabTexts } from '../src/i18n/kipler-deney.ts';
import { ALL_PARAMS, decryptAll, FLIP, FLIP_AT, hex, kiplerDef, LESSON_STAGES, MESSAGE, MODES, rejected, resultOf, sent, simulate, tagOf, type Params } from '../src/lib/kipler.ts';
import { memTopicTests, readLesson } from './bellek-ortak.ts';

const UNIT = '15-simetrik';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Çalışma kipleri',
  folder: 'calisma-kipleri',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: kiplerDef,
  texts: kiplerLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['Aynı düz blok aynı şifreli', 'yalnız aynı biti', 'yakalayan bir etiket', 'E?DT'],
    en: ['Equal plain blocks, equal cipher', 'Only the same plaintext bit', 'A tag that catches', 'E?DT'],
  },
});

const P = (kip: Params['kip'], saldiri: Params['saldiri']): Params => ({ kip, saldiri });
const plain = [...MESSAGE].map((c) => c.charCodeAt(0));
const hexes = (xs: readonly number[]) => xs.map(hex).join(' ');

describe('Çalışma kipleri değerleri', () => {
  it('saldırı yokken her kip mesajı geri verir', () => {
    for (const kip of MODES) expect(resultOf(P(kip, 'yok'))).toBe(MESSAGE);
  });

  it('ECB tekrarı gösterir, CBC ve CTR göstermez', () => {
    const ecb = sent(P('ecb', 'yok'));
    expect(hexes(ecb)).toBe('BD BF BD 09');
    expect(ecb[0]).toBe(ecb[2]);
    expect(hexes(sent(P('cbc', 'yok')))).toBe('33 44 60 C6');
    expect(hexes(sent(P('ctr', 'yok')))).toBe('4B 70 12 0F');
    for (const kip of ['cbc', 'ctr'] as const) expect(new Set(sent(P(kip, 'yok'))).size).toBe(4);
  });

  it('ECB tekrarı ancak ikinci eş blok çıkınca söylenir ve o anda iki blok da işaretlenir', () => {
    const stage = LESSON_STAGES.find((s) => s.id === 'ecb')!;
    const at = (q: number) => kiplerDef.frame(stage, q);
    const steps = simulate(stage.p).length;
    const frames = Array.from({ length: steps + 1 }, (_, k) => at(k / steps));
    const events = frames.map((f) => (f.event && typeof f.event === 'object' ? f.event.key : null));
    expect(events.slice(1, 5)).toEqual(['kip.evSifre', 'kip.evSifre', 'kip.evTekrar', 'kip.evSifre']);
    const cMarks = (q: number) => frames[q]!.memory.rows[1]!.cells.map((c) => c.mark);
    expect(cMarks(1)).toEqual([null, null, null, null]);
    expect(cMarks(2)).toEqual([null, null, null, null]);
    expect(cMarks(3)).toEqual(['miss', null, 'miss', null]);
  });

  it('bit çevirme: ECB bir bloğu, CBC iki bloğu bozar, CTR aynı biti çevirir, GCM reddeder', () => {
    const at = (kip: Params['kip']) => decryptAll(P(kip, 'bit'));
    const ecb = at('ecb');
    expect(ecb.filter((d, i) => d !== plain[i])).toHaveLength(1);
    const cbc = at('cbc');
    expect(cbc[FLIP_AT]).not.toBe(plain[FLIP_AT]);
    expect(cbc[FLIP_AT + 1]).toBe(plain[FLIP_AT + 1]! ^ FLIP);
    expect([cbc[0], cbc[3]]).toEqual([plain[0], plain[3]]);
    expect(at('ctr')).toEqual(plain.map((b, i) => (i === FLIP_AT ? b ^ FLIP : b)));
    expect(rejected(P('gcm', 'bit'))).toBe(true);
    expect(['ecb', 'cbc', 'ctr', 'gcm'].map((kip) => resultOf(P(kip as Params['kip'], 'bit')))).toEqual(['E?ET', 'E?DT', 'EWET', null]);
  });

  it('GCM etiketi şifreli metnin herhangi bir bitindeki değişikliği yakalar', () => {
    const cs = sent(P('gcm', 'yok'));
    for (let i = 0; i < cs.length; i++)
      for (let b = 0; b < 8; b++) {
        const changed = cs.map((c, j) => (j === i ? c ^ (1 << b) : c));
        expect(tagOf(changed), `${i} ${b}`).not.toBe(tagOf(cs));
      }
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('calisma-kipleri', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.ecb!.metin).toContain(hexes(sent(P('ecb', 'yok'))));
      expect(a.cbc!.metin).toContain(hexes(sent(P('cbc', 'yok'))));
      expect(a.cbc!.metin).toContain(resultOf(P('cbc', 'bit'))!);
      expect(a.ctr!.metin).toContain(resultOf(P('ctr', 'bit'))!);
    }
  });
});
