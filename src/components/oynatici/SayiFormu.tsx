import type { NumberField } from '@/lib/hesap/index.ts';

// Birkaç sayıdan oluşan girdi, örneğin datagram boyu ve MTU. Girdi metni boy=4000;mtu=1500 biçimindedir.
// Ara değerler geçersiz olabilir; kutular kullanıcının yazdığını göstermeye devam etsin diye ham metinden okunur.
export default function SayiFormu({
  value,
  onChange,
  fields,
  labels,
  invalid,
}: {
  value: string;
  onChange: (next: string) => void;
  fields: readonly NumberField[];
  labels: Readonly<Record<string, string>>;
  invalid: boolean;
}) {
  const raw = (key: string) => new RegExp(`(?:^|;)${key}=(-?\\d*)`).exec(value)?.[1] ?? '';
  const write = (key: string, next: string) => onChange(fields.map((f) => `${f.key}=${f.key === key ? next : raw(f.key)}`).join(';'));
  const outOfRange = (f: NumberField) => {
    const n = Number(raw(f.key));
    return !/^\d+$/.test(raw(f.key)) || n < f.min || n > f.max;
  };

  return (
    <div className="sayi-formu">
      {fields.map((f) => (
        <label key={f.key}>
          <span>{labels[f.key] ?? f.key}</span>
          <input
            type="number"
            min={f.min}
            max={f.max}
            step={1}
            inputMode="numeric"
            value={raw(f.key)}
            aria-invalid={invalid && outOfRange(f) ? true : undefined}
            onChange={(e) => write(f.key, e.target.value)}
          />
        </label>
      ))}
    </div>
  );
}
