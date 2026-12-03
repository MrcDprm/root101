import { resolveStates } from '@root101/cekirdek';
import { describe, expect, it } from 'vitest';
import { bitRows } from '../src/components/sahneler/BitIzgarasi.tsx';
import { calcEditTexts } from '../src/i18n/hesap-deney.ts';
import { fill } from '../src/i18n/ui.ts';
import { stuff, stuffEdits } from '../src/lib/hesap/bitdolgu.ts';
import { checksumEdits } from '../src/lib/hesap/checksum.ts';
import { crcEdits, crcTimeline, parseCrcInput } from '../src/lib/hesap/crc.ts';
import { focusStep, parseBitPart } from '../src/lib/hesap/duzenleme.ts';
import { encode, hammingEdits, parseHammingInput } from '../src/lib/hesap/hamming.ts';
import { buildTimeline, editsFor, generators, hasEdits, type GeneratorId } from '../src/lib/hesap/index.ts';

// Karar kaydı 002: her konunun sahnesindeki her bit, her adımda tıklanabilir. Tablo testi, bir değişikliğin
// geçerli bir girdi ürettiğini, konunun o girdiyle hatasız hesaplandığını ve odak adımının yeni adımlarda bulunduğunu dener.
const cases: Readonly<Partial<Record<GeneratorId, readonly string[]>>> = {
  crc: ['101110 1001', '1101011111 10011', '101110 1001 4', '1011 1000 2', '1111111111 110011 15'],
  hamming: ['0101', '0101 3', '10110100111 15', '1011 7'],
  checksum: ['Root', 'kablo', 'A', 'ağ', 'Sel am'],
  bitdolgu: ['01111110', '0101', '111111111111111111111111', '11111011111'],
};

describe('sahneden değiştirme tablosu', () => {
  it('değiştirme fonksiyonu olan konular bit ızgaralı dört konudur', () => {
    expect((Object.keys(generators) as GeneratorId[]).filter(hasEdits).sort()).toEqual(['bitdolgu', 'checksum', 'crc', 'hamming']);
  });

  for (const [id, inputs] of Object.entries(cases) as [GeneratorId, readonly string[]][]) {
    for (const input of inputs) {
      it(`${id} ${input}: her değişiklik geçerli, odak adımı yeni adımlarda var`, () => {
        const built = buildTimeline(id, input);
        if (!built.ok) throw new Error(built.error);
        let count = 0;
        for (const state of resolveStates(built.timeline)) {
          for (const row of bitRows(state)) {
            for (let i = 0; i < row.bits.length; i++) {
              for (const edit of editsFor(id, input, `${row.key}:${i}`)) {
                count++;
                expect(edit.input).not.toBe(input);
                expect(edit.input).toBe(edit.input.trim());
                const next = buildTimeline(id, edit.input);
                expect(next.ok, `${row.key}:${i} → ${edit.input}`).toBe(true);
                if (!next.ok) continue;
                const ids = next.timeline.steps.map((s) => s.id);
                const at = focusStep(ids, edit.focus);
                expect(ids[at] === edit.focus || ids[at]?.startsWith(`${edit.focus}-`), `${edit.focus} yok: ${ids.join(' ')}`).toBe(true);
                for (const lang of ['tr', 'en'] as const) {
                  const template: string | undefined = (calcEditTexts[lang] as Readonly<Record<string, string>>)[edit.label.key];
                  expect(template, edit.label.key).toBeDefined();
                  expect(fill(template ?? '', edit.label.vars ?? {})).not.toMatch(/\{\w+\}/);
                }
              }
            }
          }
        }
        expect(count).toBeGreaterThan(0);
      });
    }
  }

  it('tanınmayan parça ya da geçersiz girdi değişiklik vermez', () => {
    expect(crcEdits('101110 1001', 'yok:0')).toEqual([]);
    expect(crcEdits('101110 1001', 'veri')).toEqual([]);
    expect(crcEdits('abc', 'veri:0')).toEqual([]);
    expect(parseBitPart('veri:3')).toEqual({ row: 'veri', index: 3 });
    expect(parseBitPart('veri:-1')).toBeNull();
  });
});

describe('CRC, yolda bozulan bit', () => {
  it('girdinin üçüncü parçası bozulan bitin konumudur ve gönderilen bit sayısını aşamaz', () => {
    expect(parseCrcInput('101110 1001 4')).toEqual({ ok: true, value: { data: '101110', gen: '1001', error: 4 } });
    expect(parseCrcInput('101110 1001 9')).toEqual({ ok: true, value: { data: '101110', gen: '1001', error: 9 } });
    expect(parseCrcInput('101110 1001 10')).toEqual({ ok: false, error: 'konum' });
    expect(parseCrcInput('101110 1001 0')).toEqual({ ok: true, value: { data: '101110', gen: '1001', error: 0 } });
  });

  it('iki biti 1 olan üreteç tek bitlik bozulmayı görür, alıcının kalanı sıfır olmaz', () => {
    const t = crcTimeline({ data: '101110', gen: '1001', error: 4 });
    const ids = t.steps.map((s) => s.id);
    expect(ids.slice(-3)).toEqual(['gonder', 'bozulma', 'yakalandi']);
    const last = resolveStates(t).at(-1) ?? {};
    const rows = bitRows(last);
    expect(rows.find((r) => r.key === 'alici')?.bits).toMatch(/1/);
    const received = rows.find((r) => r.key === 'alinan');
    expect(received?.marks.indexOf('x')).toBe(3);
  });

  it('tek biti 1 olan üreteç bozulmayı göremez', () => {
    const t = crcTimeline({ data: '1011', gen: '1000', error: 2 });
    expect(t.steps.at(-1)?.id).toBe('kacti');
  });

  it('gönderilen bite tıklamak bozulmayı açar, aynı bite yeniden tıklamak kapatır', () => {
    expect(crcEdits('101110 1001', 'gonderilen:3')).toEqual([{ label: { key: 'boz' }, input: '101110 1001 4', focus: 'bozulma' }]);
    expect(crcEdits('101110 1001 4', 'alinan:3')).toEqual([{ label: { key: 'bozma' }, input: '101110 1001', focus: 'kontrol' }]);
    expect(crcEdits('101110 1001 4', 'veri:0')[0]?.input).toBe('001110 1001 4');
  });

  it('üretecin ilk biti değiştirilemez, bölünenin eklenen sıfırları veriden gelmez', () => {
    expect(crcEdits('101110 1001', 'uretec:0')).toEqual([]);
    expect(crcEdits('101110 1001', 'uretec:3')[0]?.input).toBe('101110 1000');
    expect(crcEdits('101110 1001', 'bolunen:6')).toEqual([]);
    expect(crcEdits('101110 1001', 'bolunen:5')[0]?.input).toBe('101111 1001');
  });
});

describe('Hamming, sahneden değiştirme', () => {
  it('veri bitine tıklamak doğru veri bitini çevirir', () => {
    // 0101 için konum 3, 5, 6, 7 veri bitleridir; konum 6 verinin üçüncü bitidir.
    const edits = hammingEdits('0101', 'kod:5');
    expect(edits.map((e) => e.input)).toEqual(['0111', '0101 6']);
    const p = parseHammingInput(edits[0]?.input ?? '');
    expect(p.ok && encode(p.value.data)[5]).toBe('1');
  });

  it('eşlik bitine yalnızca yolda bozulma seçeneği gelir', () => {
    expect(hammingEdits('0101', 'kod:3').map((e) => e.label.key)).toEqual(['boz']);
    expect(hammingEdits('0101 4', 'alinan:3')).toEqual([{ label: { key: 'bozma' }, input: '0101', focus: 'hatasiz' }]);
    expect(hammingEdits('0101', 'duzeltilen:0')).toEqual([]);
  });
});

describe('bit doldurma, sahneden değiştirme', () => {
  it('gönderenin eklediği 0 değiştirilemez, sonraki bitler veriye doğru eşlenir', () => {
    const data = '11111011111';
    const { bits, inserted } = stuff(data);
    expect(inserted).toEqual([5, 12]);
    expect(stuffEdits(data, 'dolgulu:5')).toEqual([]);
    // Doldurulmuş dizinin 6. sırası, verinin 5. sırasıdır.
    expect(bits[6]).toBe(data[5]);
    expect(stuffEdits(data, 'dolgulu:6')[0]?.input).toBe('11111111111');
    expect(stuffEdits(data, 'bas:0')).toEqual([]);
  });
});

describe('checksum, sahneden değiştirme', () => {
  it('bir bit çevrilince metindeki harf değişir', () => {
    // R 0x52; en sağdaki biti çevrilince 0x53, yani S olur.
    expect(checksumEdits('Root', 'kelime-1:7')).toEqual([{ label: { key: 'harf', vars: { eski: 'R', yeni: 'S' } }, input: 'Soot', focus: 'veri' }]);
    expect(checksumEdits('Root', 'kelime-2:15')[0]?.input).toBe('Roou');
  });

  it('görünmeyen harf, çok baytlı harf ve dolgu baytı değişmez', () => {
    // Yüksek bit çevrilirse bayt ASCII dışına çıkar.
    expect(checksumEdits('Root', 'kelime-1:0')).toEqual([]);
    expect(checksumEdits('ağ', 'kelime-1:12')).toEqual([]);
    expect(checksumEdits('A', 'kelime-1:12')).toEqual([]);
  });
});
