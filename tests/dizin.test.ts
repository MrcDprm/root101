import { describe, expect, it } from 'vitest';
import { fsSceneTexts } from '../src/i18n/dosya-sahne.ts';
import { dizinLabTexts } from '../src/i18n/dizin-deney.ts';
import { ALL_PARAMS, byPath, dizinDef, LESSON_STAGES, nodeOf, NODES, resolve, resultOf, ROOT, simulate, type Params } from '../src/lib/dizin.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '13-dosya-sistemi';
memTopicTests({
  name: 'Dosya ve dizin',
  folder: 'dosya-dizin',
  unit: UNIT,
  scene: fsSceneTexts,
  def: dizinDef,
  texts: dizinLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['dizin kaydında', '/home/ali', 'Kökün kendisini', 'Üç, kök'],
    en: ['directory entry', '/home/ali', 'root itself', 'Three, root'],
  },
});

const P = (yol: Params['yol'], dizin: Params['dizin']): Params => ({ yol, dizin });

describe('Dosya ve dizin değerleri', () => {
  it('ağaç tutarlı: her dizinde . kendisini, .. üst dizini gösterir; kökün üstü köktür; her kayıt var olan bir inode', () => {
    for (const n of NODES.filter((x) => x.dir)) {
      expect(n.entries[0]).toEqual({ name: '.', inode: n.inode });
      const parent = n.inode === ROOT ? n : nodeOf(n.entries[1]!.inode);
      expect(n.entries[1]!.name).toBe('..');
      expect(n.path === '/' ? '/' : n.path.slice(0, n.path.lastIndexOf('/')) || '/').toBe(parent.path);
      for (const e of n.entries.slice(2)) expect(nodeOf(e.inode).path).toBe(n.path === '/' ? `/${e.name}` : `${n.path}/${e.name}`);
    }
    expect(new Set(NODES.map((n) => n.inode)).size).toBe(NODES.length);
  });

  it('elle çözülen yollar', () => {
    // Mutlak yol çalışma dizininden bağımsız: kök, home, ali.
    for (const d of ['/home/ayse', '/home/ali', '/'] as const) expect(resultOf(P('mutlak', d))).toEqual({ inode: 14, missing: null, reads: 3 });
    expect(simulate(P('mutlak', '/')).map((s) => s.dir)).toEqual([2, 5, 9]);
    expect(resultOf(P('goreli', '/home/ayse'))).toEqual({ inode: 12, missing: null, reads: 1 });
    expect(resultOf(P('goreli', '/home/ali'))).toEqual({ inode: null, missing: 'not.txt', reads: 1 });
    expect(resultOf(P('ust', '/home/ayse'))).toEqual({ inode: 14, missing: null, reads: 3 });
    expect(resultOf(P('ust', '/home/ali'))).toEqual({ inode: 14, missing: null, reads: 3 });
    // Kökün .. kaydı köke döner, ali kökte aranır ve bulunamaz.
    expect(simulate(P('ust', '/'))).toEqual([
      { dir: 2, name: '..', found: 2 },
      { dir: 2, name: 'ali', found: null },
    ]);
  });

  it('çözümlü soru: /home/ali içinden ../ayse/./not.txt dört okumayla inode 12', () => {
    const s = resolve(byPath('/home/ali'), ['..', 'ayse', '.', 'not.txt']);
    expect(s.map((x) => x.dir)).toEqual([9, 5, 8, 8]);
    expect(s.at(-1)!.found).toBe(12);
  });

  it('bulunamayan ad çözümlemeyi durdurur; sonraki adlar aranmaz', () => {
    const s = resolve(ROOT, ['yok', 'home']);
    expect(s).toEqual([{ dir: 2, name: 'yok', found: null }]);
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    const { front } = readLesson('dosya-dizin', UNIT);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toMatch(num(ROOT));
      for (const id of ['mutlak', 'goreli', 'ust'] as const) {
        const p = LESSON_STAGES.find((s) => s.id === id)!.p;
        const r = resultOf(p);
        expect(a[id]!.metin).toMatch(num(r.inode!));
        expect(a[id]!.metin).toMatch(num(r.reads));
      }
      expect(a.ust!.metin).toMatch(num(byPath('/home')));
      // Kökten başlayınca .. yine köke çıkar ve ali kökte bulunamaz.
      expect(a.kok!.metin).toContain(resultOf(LESSON_STAGES.at(-1)!.p).missing!);
    }
    expect(resultOf(LESSON_STAGES.at(-1)!.p).inode).toBeNull();
  });
});
