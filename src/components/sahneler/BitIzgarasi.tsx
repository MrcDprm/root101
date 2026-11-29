import type { SceneState } from '@root101/cekirdek';

export interface BitRow {
  readonly id: string;
  readonly key: string;
  readonly bits: string;
  readonly value: string;
  readonly order: number;
  readonly opacity: number;
}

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
    }))
    .sort((a, b) => a.order - b.order);
}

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

interface Props {
  readonly rows: readonly BitRow[];
  readonly prefix: number | null;
  readonly diff?: number | null;
  readonly borrow?: { readonly from: number; readonly to: number } | null;
  readonly borrowLabel?: string;
  readonly labels: Readonly<Record<string, string>>;
  readonly netLabel: string;
  readonly hostLabel: string;
}

// 32 bitlik satırlar, sekizli gruplar halinde. Önek verildiğinde ağ ve cihaz bitleri iki renkle ayrılır.
export default function BitIzgarasi({ rows, prefix, labels, netLabel, hostLabel, diff = null, borrow = null, borrowLabel = '' }: Props) {
  return (
    <div className="bit-izgara">
      {rows.map((r) => (
        <div className="bit-satir" key={r.id} style={r.opacity < 1 ? { opacity: r.opacity } : undefined}>
          <span className="bit-ad">{labels[r.key] ?? r.key}</span>
          <span className="bitler" aria-hidden="true">
            {[0, 1, 2, 3].map((o) => (
              <span className="oktet" key={o}>
                {r.bits
                  .slice(o * 8, o * 8 + 8)
                  .split('')
                  .map((b, i) => {
                    const index = o * 8 + i;
                    const part = prefix === null ? '' : index < prefix ? ' ag' : ' cihaz';
                    const edge = prefix !== null && index === prefix && prefix > 0 ? ' sinir' : '';
                    const extra = `${index === diff ? ' fark' : ''}${borrow && index >= borrow.from && index < borrow.to ? ' odunc' : ''}`;
                    return (
                      <span key={i} className={`bit${b === '1' ? ' bir' : ''}${part}${edge}${extra}`}>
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
      ))}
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
    </div>
  );
}
