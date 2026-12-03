import type { SceneState } from '@root101/cekirdek';
import type { CSSProperties } from 'react';

export interface BitRow {
  readonly id: string;
  readonly key: string;
  readonly bits: string;
  readonly value: string;
  readonly order: number;
  readonly opacity: number;
  // Satır bu kadar hücre sağdan başlar; CRC bölmesinde üreteç bölünenin altına böyle hizalanır.
  readonly offset: number;
  // Her bit için bir işaret harfi, nokta işaretsiz demektir. Anlamları MARKS'ta.
  readonly marks: string;
}

// İşaret harfleri ve sınıfları: k kontrol biti, h hesaba katılan bit, x bozulan bit, d işi biten bit, c taşan elde.
export const MARKS = { k: 'i-k', h: 'i-h', x: 'i-x', d: 'i-d', c: 'i-c' } as const;
export type Mark = keyof typeof MARKS;
const isMark = (m: string): m is Mark => m in MARKS;

// Karedeki bit satırları, sıralarıyla. Belirmekte olan satır saydamlıkla gelir.
export function bitRows(frame: SceneState): BitRow[] {
  return Object.entries(frame)
    .filter(([, e]) => e.kind === 'bits' && typeof e.bits === 'string')
    .map(([id, e]) => ({
      id,
      key: String(e.key ?? ''),
      bits: String(e.bits),
      value: String(e.value ?? ''),
      order: typeof e.order === 'number' ? e.order : 0,
      opacity: typeof e.opacity === 'number' ? e.opacity : 1,
      offset: typeof e.offset === 'number' ? Math.round(e.offset) : 0,
      marks: typeof e.marks === 'string' ? e.marks : '',
    }))
    .sort((a, b) => a.order - b.order);
}

// Izgaranın düzeni: kaç bitte bir boşluk bırakılacağı ve konum numaralarının gösterilip gösterilmeyeceği.
// Düzen verilmezse IP adreslerindeki gibi sekizli gruplar kullanılır.
export interface BitLayout {
  readonly group: number;
  readonly numbered: boolean;
}

export const layoutOf = (frame: SceneState): BitLayout => {
  const l = Object.values(frame).find((e) => e.kind === 'bitlayout');
  return { group: l && typeof l.group === 'number' ? l.group : 8, numbered: !!l && l.numbered === true };
};

export const prefixOf = (frame: SceneState): number | null => {
  const p = Object.values(frame).find((e) => e.kind === 'prefix');
  return p && typeof p.n === 'number' && (p.opacity === undefined || Number(p.opacity) >= 0.5) ? Math.round(p.n) : null;
};

// Satırlar arasında farklı olan ilk bit, örneğin hedef adresin bir yönlendirme satırıyla ayrıldığı yer.
export const diffOf = (frame: SceneState): number | null => {
  const d = Object.values(frame).find((e) => e.kind === 'diff');
  return d && typeof d.at === 'number' && (d.opacity === undefined || Number(d.opacity) >= 0.5) ? Math.round(d.at) : null;
};

// Cihaz kısmından ödünç alınan bitler, alt ağlara bölmede.
export const borrowOf = (frame: SceneState): { readonly from: number; readonly to: number } | null => {
  const b = Object.values(frame).find((e) => e.kind === 'borrow');
  return b && typeof b.from === 'number' && typeof b.to === 'number' && (b.opacity === undefined || Number(b.opacity) >= 0.5)
    ? { from: Math.round(b.from), to: Math.round(b.to) }
    : null;
};

// Hücreleri gruplara böler; group 0 ise hepsi tek gruptur.
export function groups(width: number, group: number): number[][] {
  const size = group > 0 ? group : width;
  const out: number[][] = [];
  for (let i = 0; i < width; i += size) out.push(Array.from({ length: Math.min(size, width - i) }, (_, k) => i + k));
  return out;
}

// Karede görünen işaretler, lejantta gösterilmek üzere sabit sırayla.
export const marksIn = (rows: readonly BitRow[]): Mark[] =>
  (Object.keys(MARKS) as Mark[]).filter((m) => m !== 'd' && rows.some((r) => r.marks.includes(m)));

interface Props {
  readonly rows: readonly BitRow[];
  readonly prefix: number | null;
  readonly layout?: BitLayout;
  readonly diff?: number | null;
  readonly borrow?: { readonly from: number; readonly to: number } | null;
  readonly borrowLabel?: string;
  readonly labels: Readonly<Record<string, string>>;
  readonly netLabel: string;
  readonly hostLabel: string;
  // Değiştirilebilen bitler düğme olur; tıklanınca satırın anahtarı ve bitin satırdaki sırası bildirilir.
  readonly selection?: BitSelection | undefined;
}

export interface BitSelection {
  // Seçili bit, satır anahtarı ve sırasıyla, örneğin veri:3.
  readonly selected: string | null;
  readonly editable: (row: string, index: number) => boolean;
  readonly name: (row: string, index: number, bit: string) => string;
  readonly onSelect: (row: string, index: number) => void;
}

// Bit satırları gruplar halinde. Önek verildiğinde ağ ve cihaz bitleri iki renkle ayrılır;
// işaretli bitlerin anlamı konunun satır adlarında isaret-k gibi anahtarlarla yazılır.
export default function BitIzgarasi({ rows, prefix, labels, netLabel, hostLabel, layout = { group: 8, numbered: false }, diff = null, borrow = null, borrowLabel = '', selection }: Props) {
  const width = Math.max(0, ...rows.map((r) => r.offset + r.bits.length));
  const parts = groups(width, layout.group);
  const legend = marksIn(rows).filter((m) => labels[`isaret-${m}`]);
  // Telefonda sahne bu satıra kayar: bozulan bit varsa onun satırı, yoksa en son eklenen satır.
  const focus = (rows.find((r) => r.marks.includes('x')) ?? rows.at(-1))?.id;
  // Kare boyunu CSS hesaplar; bunun için bit sayısı, aradaki boşlukların toplamı ve satır sayısı verilir.
  const size = {
    '--bit-sayisi': Math.max(1, width),
    '--bosluk': `${Math.max(0, width - 1) * 2 + Math.max(0, parts.length - 1) * 10}px`,
    '--satir-sayisi': Math.max(1, rows.length + (layout.numbered ? 0.5 : 0)),
  } as CSSProperties;
  return (
    <div className="bit-izgara" style={size}>
      {layout.numbered && (
        <div className="bit-satir numarali" aria-hidden="true">
          <span className="bitler">
            {parts.map((g, o) => (
              <span className="oktet" key={o}>
                {g.map((index) => (
                  <span key={index} className="bit numara">
                    {index + 1}
                  </span>
                ))}
              </span>
            ))}
          </span>
        </div>
      )}
      {rows.map((r) => {
        // Değiştirilebilen biti olan satırda düğmeler ekran okuyucuya açıktır; diğer hücreler gizli kalır.
        // Değeri henüz yazılmamış hücre, örneğin Hamming'de yerleşmemiş eşlik bitinin ?'i, düğme olmaz.
        // IPv6 adresinde hücreler onaltılık hanedir; onlar da düğme olabilir.
        const editable = (i: number) =>
          !!selection && /^[0-9a-f]$/i.test(r.bits[i] ?? '') && r.opacity >= 0.5 && selection.editable(r.key, i);
        const live = !!selection && [...r.bits].some((_, i) => editable(i));
        return (
          <div className="bit-satir" key={r.id} data-odak={r.id === focus ? '' : undefined} style={r.opacity < 1 ? { opacity: r.opacity } : undefined}>
            <span className="bit-ad">{labels[r.key] ?? r.key}</span>
            <span className="bitler" aria-hidden={live ? undefined : true}>
              {parts.map((g, o) => (
                <span className="oktet" key={o}>
                  {g.map((index) => {
                    const b = r.bits[index - r.offset];
                    if (b === undefined) return <span key={index} className="bit bos" />;
                    const part = prefix === null ? '' : index < prefix ? ' ag' : ' cihaz';
                    const edge = prefix !== null && index === prefix && prefix > 0 ? ' sinir' : '';
                    const m = r.marks[index - r.offset] ?? '.';
                    const extra = `${index === diff ? ' fark' : ''}${borrow && index >= borrow.from && index < borrow.to ? ' odunc' : ''}${isMark(m) ? ` ${MARKS[m]}` : ''}`;
                    const className = `bit${b === '1' ? ' bir' : ''}${part}${edge}${extra}`;
                    const at = index - r.offset;
                    if (selection && editable(at)) {
                      const id = `${r.key}:${at}`;
                      return (
                        <button
                          key={index}
                          type="button"
                          className={`${className} degisir${selection.selected === id ? ' secili' : ''}`}
                          aria-label={selection.name(r.key, at, b)}
                          aria-pressed={selection.selected === id}
                          onClick={() => selection.onSelect(r.key, at)}
                        >
                          {b}
                        </button>
                      );
                    }
                    return (
                      <span key={index} className={className} aria-hidden={live ? true : undefined}>
                        {b}
                      </span>
                    );
                  })}
                </span>
              ))}
            </span>
            <span className="yazisiz">{r.bits}</span>
            <span className="bit-deger">{r.value}</span>
          </div>
        );
      })}
      {prefix !== null && (
        <p className="bit-acik">
          <span className="ornek ag" aria-hidden="true" /> {netLabel} /{prefix}
          <span className="ornek cihaz" aria-hidden="true" /> {hostLabel} {32 - prefix}
          {borrow && (
            <>
              <span className="ornek odunc" aria-hidden="true" /> {borrowLabel} {borrow.to - borrow.from}
            </>
          )}
        </p>
      )}
      {prefix === null && legend.length > 0 && (
        <p className="bit-acik">
          {legend.map((m) => (
            <span key={m} className="lejant-oge">
              <span className={`ornek ${MARKS[m]}`} aria-hidden="true" /> {labels[`isaret-${m}`]}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
