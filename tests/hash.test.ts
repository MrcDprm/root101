import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { hashLabTexts } from '../src/i18n/hash-deney.ts';
import { ALL_PARAMS, bitsChanged, byteDiffs, checksum, frame, fullBitsChanged, hashDef, LESSON_STAGES, outcomeOf, pairOf, simulate, type Params } from '../src/lib/hash.ts';
import { hexOf } from '../src/lib/sha256.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '17-hash-imza';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Hash fonksiyonları',
  folder: 'hash',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: hashDef,
  texts: hashLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['seçilen fonksiyon', 'kolay bulunur', 'yarıya yakını', 'Çarpışma direnci'],
    en: ['chosen function', 'easy to find', 'about half of the output', 'Collision resistance'],
  },
});

const P = (fonksiyon: Params['fonksiyon'], degisiklik: Params['degisiklik']): Params => ({ fonksiyon, degisiklik });
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

describe('Hash fonksiyonları değerleri', () => {
  it('elle hesaplanan sağlama toplamları; rakam yeri değişince çarpışma', () => {
    expect(hexOf(checksum('190 TL'))).toBe('0000015a');
    expect(hexOf(checksum('990 TL'))).toBe('00000162');
    expect(hexOf(checksum('910 TL'))).toBe('0000015a');
    expect(bitsChanged(P('saglama', 'bit'))).toBe(3);
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['fark', 'carpisma', 'fark', 'fark']);
  });

  it('SHA-256 özetleri Node crypto ile aynı; değişen bit sayıları', () => {
    const [a, b] = pairOf(P('sha256', 'bit'));
    expect(hexOf(a)).toBe(sha('190 TL').slice(0, 8));
    expect(hexOf(b)).toBe(sha('990 TL').slice(0, 8));
    expect(byteDiffs(P('sha256', 'bit'))).toEqual([6, 3, 6, 4]);
    expect([bitsChanged(P('sha256', 'bit')), bitsChanged(P('sha256', 'yer'))]).toEqual([19, 16]);
    expect([fullBitsChanged('bit'), fullBitsChanged('yer')]).toEqual([132, 118]);
  });

  it('çarpışmada sonda bütün baytlar kırmızı, değişen bayt sarı, aynı kalan işaretsiz', () => {
    const last = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1).memory.rows[1]!.cells.map((c) => c.mark);
    expect(last(P('saglama', 'yer'))).toEqual(['trap', 'trap', 'trap', 'trap']);
    expect(last(P('saglama', 'bit'))).toEqual([null, null, null, 'miss']);
    expect(last(P('sha256', 'bit'))).toEqual(['miss', 'miss', 'miss', 'miss']);    // Çarpışmada işlem kutusu, tablo ve kayıt da kırmızıdır; bellekle çelişmez.
    const end = (p: Params) => {
      const f = frame({ id: 'x', show: 'calisma', p }, 1);
      return [f.addr.mark, f.mmu.mark, f.trace.items.at(-1)!.mark];
    };
    expect(end(P('saglama', 'yer'))).toEqual(['trap', 'trap', 'trap']);
    expect(end(P('saglama', 'bit'))).toEqual(['miss', 'miss', 'miss']);
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('hash', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const p of [P('saglama', 'bit'), P('saglama', 'yer'), P('sha256', 'bit'), P('sha256', 'yer')]) {
        const id = p.fonksiyon === 'saglama' ? (p.degisiklik === 'bit' ? 'saglama' : 'carpisma') : p.degisiklik === 'bit' ? 'cig' : 'yer';
        const [, b] = pairOf(p);
        expect(a[id]!.metin, id).toContain(hexOf(b));
        if (outcomeOf(p) === 'fark') expect(a[id]!.metin, id).toMatch(num(bitsChanged(p)));
        if (p.fonksiyon === 'sha256') expect(a[id]!.metin, id).toMatch(num(fullBitsChanged(p.degisiklik)));
      }
      expect(front[lang].cozumluSoru.adimlar.join(' ')).toContain(sha('AB').slice(0, 8));
      expect(front[lang].cozumluSoru.adimlar.join(' ')).toContain(sha('BA').slice(0, 8));
    }
  });
});
