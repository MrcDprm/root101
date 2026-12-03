import { useId } from 'react';
import { LINKS, NODES, parseGraph, formatGraph, type Graph, type Link, type Node } from '@/lib/hesap/dijkstra.ts';

// Dijkstra girdisi: kaynak düğüm ve her bağlantının maliyeti. Metin biçimine çevrilip üreticiye verilir.
export default function GrafFormu({
  value,
  onChange,
  sourceLabel,
  costsLabel,
  invalid,
}: {
  value: string;
  onChange: (next: string) => void;
  sourceLabel: string;
  costsLabel: string;
  invalid: boolean;
}) {
  const id = useId();
  const parsed = parseGraph(value);
  // Ara değerler geçersiz olabilir; kutular kullanıcının yazdığını göstermeye devam etsin diye ham metinden okunur.
  // Kopuk bağlantı metinde uv=- olarak durur, kutuda boş görünür.
  const raw = (key: string) => {
    const v = new RegExp(`${key}=(-?\\d*)`).exec(value)?.[1] ?? '';
    return v === '-' ? '' : v;
  };
  const source = parsed.ok ? parsed.value.source : ((/kaynak=([a-z])/.exec(value)?.[1] ?? 'u') as Node);
  // Boş bırakılan kutu kopuk bağlantıdır.
  const write = (patch: Partial<{ source: Node; link: Link; cost: string }>) => {
    const costs = Object.fromEntries(
      LINKS.map((l) => {
        const c = l === patch.link ? (patch.cost ?? '') : raw(l);
        return [l, c === '' ? null : c];
      }),
    );
    const g = { source: patch.source ?? source, costs } as unknown as Graph;
    onChange(formatGraph(g));
  };

  return (
    <div className="graf-formu">
      <label htmlFor={`${id}-kaynak`}>{sourceLabel}</label>
      <select id={`${id}-kaynak`} value={source} onChange={(e) => write({ source: e.target.value as Node })}>
        {NODES.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
      <fieldset>
        <legend>{costsLabel}</legend>
        <div className="maliyetler">
          {LINKS.map((l) => (
            <label key={l} className="maliyet">
              <span>
                {l[0]} – {l[1]}
              </span>
              <input
                type="number"
                min={1}
                max={99}
                step={1}
                inputMode="numeric"
                value={raw(l)}
                aria-invalid={invalid && raw(l) !== '' && !/^\d+$/.test(raw(l)) ? true : undefined}
                onChange={(e) => write({ link: l, cost: e.target.value })}
              />
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
