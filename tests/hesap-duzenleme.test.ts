import { resolveStates } from '@root101/cekirdek';
import { describe, expect, it } from 'vitest';
import { bitRows } from '../src/components/sahneler/BitIzgarasi.tsx';
import { calcEditTexts } from '../src/i18n/hesap-deney.ts';
import { fill } from '../src/i18n/ui.ts';
import { stuff, stuffEdits } from '../src/lib/hesap/bitdolgu.ts';
import { DEFAULT_COSTS, dijkstraEdits, formatGraph, parseGraph } from '../src/lib/hesap/dijkstra.ts';
import { dvEdits } from '../src/lib/hesap/dv.ts';
import { subnetEdits } from '../src/lib/hesap/altaglar.ts';
import { cidrEdits } from '../src/lib/hesap/cidr.ts';
import { ipv4Edits } from '../src/lib/hesap/ipv4.ts';
import { routeEdits } from '../src/lib/hesap/yonlendirme.ts';
import { lineEdits, signalOf } from '../src/lib/hesap/hatkodlama.ts';
import { ipv6Edits } from '../src/lib/hesap/ipv6adres.ts';
import { chartOf, congestionEdits, congestionTimeline, parseCongestionInput, segments, trace } from '../src/lib/hesap/tikaniklik.ts';
import { checksumEdits } from '../src/lib/hesap/checksum.ts';
import { ethEdits, ethernet, MIN_DATA } from '../src/lib/hesap/ethernet.ts';
import { ipv6HeaderEdits } from '../src/lib/hesap/ipv6baslik.ts';
import { barOf, fragEdits, fragment, headerOf, parseFragInput } from '../src/lib/hesap/parcalama.ts';
import { headerCells } from '../src/lib/baslik.ts';
import { crcEdits, crcTimeline, parseCrcInput } from '../src/lib/hesap/crc.ts';
import { focusStep, parseBitPart } from '../src/lib/hesap/duzenleme.ts';
import { encode, hammingEdits, parseHammingInput } from '../src/lib/hesap/hamming.ts';
import { buildTimeline, editsFor, generators, hasEdits, type GeneratorId } from '../src/lib/hesap/index.ts';

const kurose = formatGraph({ source: 'u', costs: DEFAULT_COSTS });

// Karar kaydı 002: her konunun sahnesindeki her bit, router ve bağlantı, her adımda tıklanabilir. Tablo testi, bir değişikliğin
// geçerli bir girdi ürettiğini, konunun o girdiyle hatasız hesaplandığını ve odak adımının yeni adımlarda bulunduğunu dener.
const cases: Readonly<Partial<Record<GeneratorId, readonly string[]>>> = {
  crc: ['101110 1001', '1101011111 10011', '101110 1001 4', '1011 1000 2', '1111111111 110011 15'],
  hamming: ['0101', '0101 3', '10110100111 15', '1011 7'],
  checksum: ['Root', 'kablo', 'A', 'ağ', 'Sel am'],
  bitdolgu: ['01111110', '0101', '111111111111111111111111', '11111011111'],
  dijkstra: [kurose, kurose.replace('kaynak=u', 'kaynak=z').replace('uv=2', 'uv=-'), kurose.replace('ux=1', 'ux=99').replace('wz=5', 'wz=1')],
  ipv4: ['172.16.5.9 255.255.240.0', '8.8.8.8 255.255.255.255', '10.0.0.1 0.0.0.0', '192.168.1.20 255.255.255.0'],
  cidr: ['192.168.10.77/26', '10.0.0.1/0', '8.8.8.8/32', '172.16.40.7/20'],
  altaglar: ['192.168.10.0/24 4', '10.0.0.0/8 8', '192.168.10.0/27 2', '0.0.0.0/0 3'],
  yonlendirme: ['10.20.30.77', '8.8.8.8', '192.168.1.40', '0.0.0.0'],
  dv: ['xy=4;yz=1;xz=50;yeni=60', 'xy=1;yz=1;xz=1;yeni=2', 'xy=99;yz=99;xz=99;yeni=98', 'xy=5;yz=1;xz=50;yeni=6'],
  hatkodlama: ['11110000', '0000', '1010101010101010', '0110'],
  ipv6: ['fe80::1a2b:3cff:fe4d:5e6f', '::1', 'ff02::1', '2001:db8:0:1:1:1:1:1', '1:2:3:4:5:6:7:8'],
  tikaniklik: ['esik=8;ack=0;zaman=0', 'esik=16;ack=8;zaman=16', 'esik=2;ack=19;zaman=0', 'esik=32;ack=0;zaman=1', 'esik=8;ack=1;zaman=8'],
  ethernet: ['Merhaba', 'Merhaba d', 'ok👍🏽', 'A', 'ağ', 'x'.repeat(46), 'a'.repeat(200), 'ş'.repeat(100)],
  ipv6baslik: ['Merhaba', 'Merhaba d', 'A', 'a'.repeat(200), 'ş'.repeat(100)],
  parcalama: ['boy=4000;mtu=1500', 'boy=1000;mtu=1500', 'boy=2000;mtu=1500', 'boy=400;mtu=68', 'boy=65535;mtu=65535', 'boy=65535;mtu=9000'],
};

// Bir adımda tıklanabilecek parçalar: bit ızgarasında hücreler, router'lı sahnede router'lar ve kablolar,
// sinyal sahnesinde bitler, grafikte tur noktaları, başlık yapısında alanlar ve çubuğun parçaları.
function partsOf(id: GeneratorId, input: string, state: Parameters<typeof bitRows>[0]): string[] {
  const built = buildTimeline(id, input);
  if (built.ok && built.scene) return [...built.scene.devices.map((d) => d.id), ...built.scene.cables.map((c) => c.id)];
  const signal = signalOf(state);
  if (signal) return Array.from(signal.bits, (_, i) => `bit-${i}`);
  const chart = chartOf(state);
  if (chart) return chart.rounds.map((r) => `nokta-${r.round}`);
  const header = headerOf(state);
  if (header) return [...headerCells(header.frame, 0).map((c) => c.id), ...(barOf(state)?.parts.map((p) => `cubuk-${p.id}`) ?? [])];
  return bitRows(state).flatMap((row) => Array.from(row.bits, (_, i) => `${row.key}:${i}`));
}

describe('sahneden değiştirme tablosu', () => {
  it('hesaplanan on altı konunun hepsinde değiştirme fonksiyonu ve tablo testi vardır', () => {
    const ids = Object.keys(generators) as GeneratorId[];
    expect(ids).toHaveLength(16);
    expect(ids.filter((id) => !hasEdits(id))).toEqual([]);
    expect(ids.filter((id) => !cases[id])).toEqual([]);
  });

  for (const [id, inputs] of Object.entries(cases) as [GeneratorId, readonly string[]][]) {
    for (const input of inputs) {
      it(`${id} ${input}: her değişiklik geçerli, odak adımı yeni adımlarda var`, () => {
        const built = buildTimeline(id, input);
        if (!built.ok) throw new Error(built.error);
        let count = 0;
        // Bir parça birçok adımda görünür; her parça bir kez denenir.
        const parts = new Set(resolveStates(built.timeline).flatMap((state) => partsOf(id, input, state)));
        for (const part of parts) {
          for (const edit of editsFor(id, input, part)) {
            count++;
            expect(edit.input).not.toBe(input);
            expect(edit.input).toBe(edit.input.trim());
            const next = buildTimeline(id, edit.input);
            expect(next.ok, `${part} → ${edit.input}`).toBe(true);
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

describe('Dijkstra, sahneden değiştirme', () => {
  it('kaynak olmayan router kaynak yapılabilir, kaynağın kendisine seçenek gelmez', () => {
    expect(dijkstraEdits(kurose, 'u')).toEqual([]);
    expect(dijkstraEdits(kurose, 'w')).toEqual([{ label: { key: 'kaynak', vars: { n: 'w' } }, input: kurose.replace('kaynak=u', 'kaynak=w'), focus: 'baslangic' }]);
  });

  it('maliyet 1 ise yalnızca artar; kaynağın bağlantısı ilk adımda incelendiği için oynatıcı baştan başlar', () => {
    expect(dijkstraEdits(kurose, 'link-ux').map((e) => [e.label.key, e.input, e.focus])).toEqual([
      ['maliyet', kurose.replace('ux=1', 'ux=2'), 'baslangic'],
      ['kopar', kurose.replace('ux=1', 'ux=-'), 'baslangic'],
    ]);
  });

  it('bağlantı, iki ucundan biri ilk seçildiği turdan değişir', () => {
    // u kaynakken seçilme sırası x, v, y, w, z; y ile z arasındaki bağlantı y'nin seçildiği 3. turda incelenir.
    for (const e of dijkstraEdits(kurose, 'link-yz')) expect(e.focus).toMatch(/^(tur|sabit)-3$/);
  });

  it('ağı bölecek kopma önerilmez, kopuk bağlantı varsayılan maliyetiyle geri takılır', () => {
    const cut = kurose.replace('wz=5', 'wz=-');
    expect(dijkstraEdits(cut, 'link-yz').map((e) => e.label.key)).toEqual(['maliyet', 'maliyet']);
    expect(dijkstraEdits(cut, 'link-wz')).toEqual([
      expect.objectContaining({ label: { key: 'tak', vars: { yeni: 5 } }, input: kurose }),
    ]);
    const restored = parseGraph(dijkstraEdits(cut, 'link-wz')[0]?.input ?? '');
    expect(restored.ok && restored.value.costs.wz).toBe(5);
  });

  it('tanınmayan parça değişiklik vermez', () => {
    expect(dijkstraEdits(kurose, 'link-ab')).toEqual([]);
    expect(dijkstraEdits(kurose, 'maliyet-uv')).toEqual([]);
    expect(dijkstraEdits('kaynak=u', 'link-uv')).toEqual([]);
  });
});

describe('distance vector, sahneden değiştirme', () => {
  const dv = 'xy=4;yz=1;xz=50;yeni=60';

  it('x ile y arasındaki bağlantıda önceki ve sonraki maliyet ayrı düğmelerdir, sonraki değişince oynatıcı değişimden başlar', () => {
    expect(dvEdits(dv, 'link-xy').map((e) => [e.label.key, e.input, e.focus])).toEqual([
      ['onceki', 'xy=3;yz=1;xz=50;yeni=60', 'baslangic'],
      ['onceki', 'xy=5;yz=1;xz=50;yeni=60', 'baslangic'],
      ['sonraki', 'xy=4;yz=1;xz=50;yeni=59', 'degisim'],
      ['sonraki', 'xy=4;yz=1;xz=50;yeni=61', 'degisim'],
    ]);
  });

  it('öbür bağlantılarda yalnızca maliyet değişir, sınırın dışına çıkılmaz', () => {
    expect(dvEdits('xy=1;yz=1;xz=99;yeni=3', 'link-xz').map((e) => [e.label.key, e.input])).toEqual([['maliyet', 'xy=1;yz=1;xz=98;yeni=3']]);
    expect(dvEdits('xy=1;yz=1;xz=99;yeni=3', 'link-xy').map((e) => e.input)).toEqual(['xy=2;yz=1;xz=99;yeni=3', 'xy=1;yz=1;xz=99;yeni=2', 'xy=1;yz=1;xz=99;yeni=4']);
    expect(dvEdits(dv, 'x')).toEqual([]);
  });

  it('iki maliyeti eşitleyecek seçenek önerilmez', () => {
    // Önceki 5, sonraki 6: önceki 6 olamaz, sonraki 5 olamaz.
    expect(dvEdits('xy=5;yz=1;xz=50;yeni=6', 'link-xy').map((e) => e.input)).toEqual(['xy=4;yz=1;xz=50;yeni=6', 'xy=5;yz=1;xz=50;yeni=7']);
  });
});

describe('adres hesapları, sahneden değiştirme', () => {
  it('IPv4: adresin biti çevrilir ve oynatıcı o sekizliden başlar; maskeye tıklamak öneki değiştirir', () => {
    const input = '172.16.5.9 255.255.240.0';
    expect(ipv4Edits(input, 'ip:31')).toEqual([{ label: { key: 'cevir', vars: { yeni: 0 } }, input: '172.16.5.8 255.255.240.0', focus: 'oktet-4' }]);
    // /20 maskesinde 20. sıradaki bit 0'dır; tıklanınca maske o bite kadar uzar. 3. sıradaki bit 1'dir; maske ondan önce biter.
    expect(ipv4Edits(input, 'maske:20')[0]).toEqual({ label: { key: 'onek', vars: { yeni: 21 } }, input: '172.16.5.9 255.255.248.0', focus: 'maske' });
    expect(ipv4Edits(input, 'maske:3')[0]?.input).toBe('172.16.5.9 224.0.0.0');
  });

  it('CIDR: ağ ve yayın satırında yalnızca ağ kısmının bitleri değişir', () => {
    expect(cidrEdits('192.168.10.77/26', 'ag:30')).toEqual([]);
    expect(cidrEdits('192.168.10.77/26', 'ag:0')).toEqual([{ label: { key: 'cevir', vars: { yeni: 0 } }, input: '64.168.10.77/26', focus: 'ag' }]);
    expect(cidrEdits('192.168.10.77/26', 'maske:25')).toEqual([{ label: { key: 'onek', vars: { yeni: 25 } }, input: '192.168.10.77/25', focus: 'onek' }]);
  });

  it('alt ağlar: ödünç bitlere tıklamak sayıyı değiştirir, ağı bozacak önek önerilmez', () => {
    expect(subnetEdits('192.168.10.0/24 4', 'alt:24').map((e) => e.input)).toEqual(['192.168.10.0/24 3', '192.168.10.0/24 5']);
    expect(subnetEdits('192.168.10.0/24 4', 'alt:23')).toEqual([]);
    expect(subnetEdits('192.168.10.0/24 4', 'ag:24').map((e) => e.input)).toEqual(['192.168.10.0/25 4']);
    // 10 ikilikte 00001010; 23. bit 0 olduğu için /23 geçerli, 22. bit 1 olduğu için /22 ağ adresi olmaz.
    expect(subnetEdits('192.168.10.0/24 4', 'ag:23').map((e) => e.input)).toEqual(['192.168.11.0/24 4', '192.168.10.0/23 4']);
    expect(subnetEdits('192.168.10.0/24 4', 'ag:22').map((e) => e.input)).toEqual(['192.168.8.0/24 4']);
    expect(subnetEdits('192.168.10.0/28 2', 'ag:29')).toEqual([]);
  });

  it('yönlendirme: oynatıcı öneki bu biti kapsayan ilk satırdan başlar', () => {
    expect(routeEdits('10.20.30.77', 'hedef:31')).toEqual([{ label: { key: 'cevir', vars: { yeni: 0 } }, input: '10.20.30.76', focus: 'secim-dogrudan' }]);
    expect(routeEdits('10.20.30.77', 'hedef:20')[0]?.focus).toBe('farkli-4');
    expect(routeEdits('10.20.30.77', 'hedef:5')[0]).toEqual({ label: { key: 'cevir', vars: { yeni: 1 } }, input: '14.20.30.77', focus: 'farkli-2' });
    expect(routeEdits('10.20.30.77', 'rota:3')).toEqual([]);
  });
});

describe('hat kodlama, sahneden değiştirme', () => {
  it('bite tıklamak o biti çevirir ve NRZ adımından oynatır', () => {
    expect(lineEdits('11110000', 'bit-0')).toEqual([{ label: { key: 'cevir', vars: { yeni: '0' } }, input: '01110000', focus: 'nrz' }]);
    expect(lineEdits('11110000', 'bit-7')[0]?.input).toBe('11110001');
  });

  it('dizinin dışındaki bit ve tanınmayan parça değişiklik vermez', () => {
    expect(lineEdits('11110000', 'bit-8')).toEqual([]);
    expect(lineEdits('11110000', 'satir-nrz')).toEqual([]);
    expect(lineEdits('12', 'bit-0')).toEqual([]);
  });
});

describe('IPv6 adresi, sahneden değiştirme', () => {
  it('haneye tıklamak o hanenin grubunu sıfırlar ya da 1 yapar', () => {
    // ::1'de son grup 1, diğerleri 0. Son satırın 15. hanesi 8. gruptadır.
    expect(ipv6Edits('::1', 'son:15')).toEqual([{ label: { key: 'grupSifir', vars: { n: 8 } }, input: '0000:0000:0000:0000:0000:0000:0000:0000', focus: 'kisaltma' }]);
    expect(ipv6Edits('::1', 'ilk:0')[0]?.input).toBe('0001:0000:0000:0000:0000:0000:0000:0001');
    expect(ipv6Edits('::1', 'ilk:0')[0]?.label).toEqual({ key: 'grupBir', vars: { n: 1 } });
  });

  it('kısa yazım satırı ve sınır dışındaki hane değişiklik vermez', () => {
    expect(ipv6Edits('::1', 'kisa:0')).toEqual([]);
    expect(ipv6Edits('::1', 'son:16')).toEqual([]);
    expect(ipv6Edits('xyz', 'ilk:0')).toEqual([]);
  });
});

describe('tıkanıklık kontrolü, sahneden değiştirme', () => {
  const input = 'esik=16;ack=8;zaman=0';

  it('kaybı olan tura tıklamak kaybı kaldırır', () => {
    expect(congestionEdits(input, 'nokta-8').map((e) => [e.label.key, e.input])).toEqual([['kayipYok', 'esik=16;ack=0;zaman=0']]);
  });

  it('kaybı olmayan turda iki olay önerilir, diğer kayba çok yakın olan önerilmez', () => {
    expect(congestionEdits(input, 'nokta-15').map((e) => e.input)).toEqual(['esik=16;ack=15;zaman=0', 'esik=16;ack=8;zaman=15']);
    // 12. tur 8. turdaki kayba 7 turdan yakın; zaman aşımı oraya konamaz, üç ACK ise 8. turdan taşınır.
    expect(congestionEdits(input, 'nokta-12').map((e) => e.label.key)).toEqual(['ucAck']);
  });

  it('oynatıcı değişikliğin ilk göründüğü turu içeren adımdan başlar', () => {
    // Üç ACK 8. turdan 15. tura taşınınca 8. turdan sonrası değişir.
    const [moved] = congestionEdits(input, 'nokta-15');
    const next = parseCongestionInput(moved?.input ?? '');
    if (!next.ok) throw new Error('girdi geçersiz');
    const segs = segments(trace(next.value));
    const ids = congestionTimeline(next.value).steps.map((s) => s.id);
    const k = ids.indexOf(moved?.focus ?? '') - 1;
    expect(segs[k]?.from).toBeLessThanOrEqual(8);
    expect(segs[k]?.to).toBeGreaterThanOrEqual(8);
  });

  it('son tur ve tanınmayan parça değişiklik vermez', () => {
    expect(congestionEdits(input, 'nokta-20')).toEqual([]);
    expect(congestionEdits(input, 'nokta-0')).toEqual([]);
    expect(congestionEdits(input, 'olay-8')).toEqual([]);
  });
});

describe('Ethernet, sahneden değiştirme', () => {
  it('veriye tıklayınca bir nokta eklenir ya da son karakter silinir; boş kalacak veri önerilmez', () => {
    expect(ethEdits('Merhaba', 'cubuk-veri').map((e) => e.input)).toEqual(['Merhaba.', 'Merhab']);
    expect(ethEdits('A', 'cubuk-veri').map((e) => e.input)).toEqual(['A.']);
    expect(ethEdits('a'.repeat(200), 'cubuk-veri').map((e) => e.input)).toEqual(['a'.repeat(199)]);
    expect(ethEdits('ağ', 'cubuk-veri')[1]?.input).toBe('a');
  });

  it('son karakter silinince sonda kalan boşluk da gider, emoji tek seferde silinir', () => {
    // Girdi kutusu trim ederek kaydeder; önerilen girdi kutuya yazılanla aynı olmalı.
    expect(ethEdits('Merhaba d', 'cubuk-veri')[1]?.input).toBe('Merhaba');
    expect(ethEdits('ok👍🏽', 'cubuk-veri')[1]?.input).toBe('ok');
    expect(ethEdits('ok🇹🇷', 'cubuk-veri')[1]?.input).toBe('ok');
  });

  it('dolguya tıklayınca veri noktayla 46 bayta tamamlanır ve dolgu kalmaz', () => {
    const [e] = ethEdits('Merhaba', 'cubuk-dolgu');
    expect(e?.label).toEqual({ key: 'doldur', vars: { n: MIN_DATA } });
    expect(ethernet(e?.input ?? '')).toMatchObject({ data: 46, padding: 0 });
    expect(ethEdits('x'.repeat(46), 'cubuk-dolgu')).toEqual([]);
  });

  it("FCS'ye tıklayınca bir karakterin bir biti çevrilir ve FCS tamamen değişir", () => {
    const [e] = ethEdits('Merhaba', 'cubuk-fcs');
    expect(e).toEqual({ label: { key: 'karakter', vars: { n: 1, yeni: 'L' } }, input: 'Lerhaba', focus: 'fcs' });
    expect(ethernet('Lerhaba').fcs).not.toBe(ethernet('Merhaba').fcs);
    // Türkçe harf ve boşluk atlanır; çevrilecek ASCII karakter yoksa seçenek yoktur.
    expect(ethEdits('Şeker', 'cubuk-fcs')[0]?.input).toBe('Şdker');
    expect(ethEdits(' x', 'cubuk-fcs')[0]?.label.vars).toEqual({ n: 2, yeni: 'y' });
    expect(ethEdits('şğ', 'cubuk-fcs')).toEqual([]);
  });

  it('başlıktaki sabit alanlar ve tanınmayan parçalar değişiklik vermez', () => {
    for (const part of ['dst', 'src', 'type', 'cubuk-yok', 'veri:0']) expect(ethEdits('Merhaba', part)).toEqual([]);
    expect(ethEdits('', 'cubuk-veri')).toEqual([]);
  });
});

describe('IPv6 başlığı, sahneden değiştirme', () => {
  it("Payload Length'e ya da yüke tıklayınca veri bir karakter uzar ya da kısalır, oynatıcı uzunluk adımından başlar", () => {
    for (const part of ['plen', 'cubuk-yuk']) {
      expect(ipv6HeaderEdits('Merhaba', part)).toEqual([
        { label: { key: 'noktaEkle', vars: {} }, input: 'Merhaba.', focus: 'uzunluk' },
        { label: { key: 'sonSil', vars: {} }, input: 'Merhab', focus: 'uzunluk' },
      ]);
    }
  });

  it('başlığın diğer alanları ve başlık parçası değişiklik vermez', () => {
    for (const part of ['version', 'hlim', 'src', 'dst', 'cubuk-baslik']) expect(ipv6HeaderEdits('Merhaba', part)).toEqual([]);
  });
});

describe('parçalama, sahneden değiştirme', () => {
  const parts = (input: string) => {
    const p = parseFragInput(input);
    return p.ok ? fragment(p.value).parts.length : 0;
  };

  it('çubuğa tıklayınca MTU, parça sayısı bir azalacak ya da artacak en yakın değere gelir', () => {
    const edits = fragEdits('boy=4000;mtu=1500', 'cubuk-parca-2');
    expect(edits.map((e) => e.input)).toEqual(['boy=4000;mtu=2012', 'boy=4000;mtu=1340']);
    expect(edits.map((e) => parts(e.input))).toEqual([2, 4]);
    expect(edits[0]?.label).toEqual({ key: 'mtuParca', vars: { yeni: 2012, t: 2 } });
    // Bir az parça için MTU'nun 8 eksiği bir parça daha verir; seçilen değer sınırdadır.
    expect(parts('boy=4000;mtu=2004')).toBe(3);
    expect(parts('boy=4000;mtu=1348')).toBe(3);
  });

  it('iki parçadan bire inince MTU datagram boyuna eşitlenir ve oynatıcı sığma adımından başlar', () => {
    expect(fragEdits('boy=2000;mtu=1500', 'cubuk-butun')[0]).toEqual({ label: { key: 'mtuTek', vars: { yeni: 2000 } }, input: 'boy=2000;mtu=2000', focus: 'sigar' });
  });

  it('sığan datagramda yalnızca bir fazla parça önerilir; sekiz parçada fazlası önerilmez', () => {
    expect(fragEdits('boy=1000;mtu=1500', 'cubuk-butun').map((e) => parts(e.input))).toEqual([2]);
    expect(fragEdits('boy=400;mtu=68', 'cubuk-parca-8').map((e) => parts(e.input))).toEqual([7]);
  });

  it('olmayan parça ve başlık alanları değişiklik vermez', () => {
    expect(fragEdits('boy=4000;mtu=1500', 'cubuk-parca-4')).toEqual([]);
    expect(fragEdits('boy=4000;mtu=1500', 'tl')).toEqual([]);
    expect(fragEdits('boy=4000;mtu=1500', 'parca-1')).toEqual([]);
  });
});
