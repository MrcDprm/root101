import { describe, expect, it } from 'vitest';
import { fsSceneTexts } from '../src/i18n/dosya-sahne.ts';
import { inodeLabTexts } from '../src/i18n/inode-deney.ts';
import { ALL_PARAMS, FILE, inodeDef, LESSON_STAGES, linksOf, reachKb, readOk, simulate, SYMLINK, type Params } from '../src/lib/inode.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '13-dosya-sistemi';
memTopicTests({
  name: 'inode ve bağlantılar',
  folder: 'inode',
  unit: UNIT,
  scene: fsSceneTexts,
  def: inodeDef,
  texts: inodeLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ["aynı inode'u", 'Bağ sayısı 1', 'yalnız bir yol', 'Yol bulunamadı'],
    en: ['same inode', 'drops to 1', 'nothing but a path', 'Path not found'],
  },
});

const P = (tur: Params['tur'], olay: Params['olay']): Params => ({ tur, olay });

describe('inode ve bağlantılar değerleri', () => {
  it('sert bağlantı her olayda okunur, sembolik bağlantı asıl ad gidince kırılır', () => {
    for (const olay of ['yok', 'tasi', 'sil'] as const) expect(readOk(P('sert', olay))).toBe(true);
    expect(readOk(P('sembolik', 'yok'))).toBe(true);
    expect(readOk(P('sembolik', 'tasi'))).toBe(false);
    expect(readOk(P('sembolik', 'sil'))).toBe(false);
  });

  it('bağ sayısı: sert bağlantı artırır, silme azaltır; sıfırda inode serbest kalır', () => {
    expect(linksOf(P('sert', 'yok'))).toBe(2);
    expect(linksOf(P('sert', 'sil'))).toBe(1);
    expect(linksOf(P('sembolik', 'yok'))).toBe(1);
    expect(linksOf(P('sembolik', 'sil'))).toBe(0);
    for (const p of ALL_PARAMS)
      for (const s of simulate(p)) {
        const f = s.inodes.find((x) => x.inode === FILE)!;
        // Bağ sayısı dizinde inode 12'yi gösteren ad sayısına eşittir.
        expect(f.links).toBe(s.dir.filter((e) => e.inode === FILE).length);
        expect(f.free).toBe(f.links === 0);
      }
  });

  it('sembolik bağlantı kendi inode numarasını alır ve içinde yol tutar; sert bağlantı yeni inode açmaz', () => {
    const sym = simulate(P('sembolik', 'yok'))[0]!;
    expect(sym.inode).toBe(SYMLINK);
    expect(sym.inodes.find((x) => x.inode === SYMLINK)).toMatchObject({ kind: 'sembolik', target: 'not.txt', links: 1 });
    const hard = simulate(P('sert', 'yok'))[0]!;
    expect(hard.inode).toBe(FILE);
    expect(hard.inodes).toHaveLength(1);
  });

  it('çözümlü soru: 12 doğrudan ve bir dolaylı gösterge 4144 KB', () => {
    expect(reachKb(12, 4, 4)).toBe(4144);
    const { front } = readLesson('inode', UNIT);
    for (const lang of ['tr', 'en'] as const) expect(front[lang].cozumluSoru.cevap).toMatch(num(reachKb(12, 4, 4)));
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    const { front } = readLesson('inode', UNIT);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toMatch(num(FILE));
      expect(a.sert!.metin).toMatch(num(linksOf(P('sert', 'yok'))));
      expect(a.sert!.metin).toMatch(num(linksOf(P('sert', 'sil'))));
      expect(a.sembolik!.metin).toMatch(num(SYMLINK));
      expect(a.sembolik!.metin).toMatch(num(linksOf(P('sembolik', 'yok'))));
      expect(a.kirik!.metin).toMatch(num(linksOf(P('sembolik', 'sil'))));
    }
  });
});
