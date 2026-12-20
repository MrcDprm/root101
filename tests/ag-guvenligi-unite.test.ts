import { describe, expect, it } from 'vitest';
import { agGuvenligiSceneTexts } from '../src/i18n/ag-guvenligi-sahne.ts';
import { arpZehirLabTexts } from '../src/i18n/arpzehir-deney.ts';
import { dmzLabTexts } from '../src/i18n/dmz-deney.ts';
import { dosLabTexts } from '../src/i18n/dos-deney.ts';
import { durumLabTexts } from '../src/i18n/durum-deney.ts';
import { duvarLabTexts } from '../src/i18n/duvar-deney.ts';
import { idsLabTexts } from '../src/i18n/ids-deney.ts';
import { wpaLabTexts } from '../src/i18n/wpa-deney.ts';
import type { MemFrame } from '../src/lib/bellek.ts';
import { localNumbers, renderText, type LabText } from '../src/lib/deney.ts';
import * as arpzehir from '../src/lib/arpzehir.ts';
import * as dmz from '../src/lib/dmz.ts';
import * as dos from '../src/lib/dos.ts';
import * as durum from '../src/lib/durum.ts';
import * as duvar from '../src/lib/duvar.ts';
import * as ids from '../src/lib/ids.ts';
import * as wpa from '../src/lib/wpa.ts';
import { frameTexts, LANGS, readLesson } from './bellek-ortak.ts';

const UNIT = '19-ag-guvenligi';
const FOLDERS = ['guvenlik-duvari', 'durum-tutan-guvenlik-duvari', 'ids-ips', 'dmz', 'kablosuz-guvenlik', 'arp-zehirleme', 'hizmet-engelleme'];

interface Sim {
  readonly ALL_PARAMS: readonly object[];
  readonly frame: (stage: { id: string; show: 'calisma'; p: never }, q: number) => MemFrame;
  readonly experiment: (p: never) => { readonly texts: readonly LabText[] };
}
const SIMS = [duvar, durum, ids, dmz, wpa, arpzehir, dos] as unknown as readonly Sim[];
const LAB_TEXTS = [duvarLabTexts, durumLabTexts, idsLabTexts, dmzLabTexts, wpaLabTexts, arpZehirLabTexts, dosLabTexts];
// Bozulmuş IP adresi: dört sayı noktalarla ayrılmış, ama aralarında virgül de var, 192,168,1.1 gibi.
const brokenIp = (t: string) => /\d+[.,]\d+[.,]\d+[.,]\d+/.test(t) && /\d,\d/.test(t);

describe('Ağ güvenliği ünitesi', () => {
  it('doğru cevapların sırası konudan konuya değişir; iki dilde aynıdır', () => {
    const orders = FOLDERS.map((f) => {
      const { front } = readLesson(f, UNIT, 'guvenlik');
      const [tr, en] = LANGS.map((l) => front[l].sorular.map((q) => q.dogru).join(','));
      expect(en, f).toBe(tr);
      return tr;
    });
    // Aynı sıra iki konuda tekrar etmez; öğrenci önceki konudan sırayı ezberleyemez.
    expect(new Set(orders).size).toBe(FOLDERS.length);
  });

  it('sahnelerdeki Türkçe yazılarda IP adresleri bozulmaz', () => {
    const broken = new Set<string>();
    for (const m of SIMS)
      for (const p of m.ALL_PARAMS)
        for (let i = 0; i <= 20; i++)
          for (const t of frameTexts(m.frame({ id: 'x', show: 'calisma', p: p as never }, i / 20), 'tr', agGuvenligiSceneTexts))
            if (brokenIp(t)) broken.add(t);
    expect([...broken]).toEqual([]);
  });

  it('adım metinlerinde de Türkçede IP adresleri bozulmaz', () => {
    const broken = new Set<string>();
    SIMS.forEach((m, i) => {
      const tr = LAB_TEXTS[i]!.tr;
      for (const p of m.ALL_PARAMS)
        for (const text of m.experiment(p as never).texts) {
          const metin = localNumbers(renderText(text, tr.steps, tr.names, tr.and).metin, 'tr');
          if (brokenIp(metin)) broken.add(metin);
        }
    });
    expect([...broken]).toEqual([]);
  });
});
