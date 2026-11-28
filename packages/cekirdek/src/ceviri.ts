// Eksik çeviri kontrolü: bir dildeki metin dosyası, ana dildekiyle aynı yapıda olmalı.
// Anahtarlar ve liste uzunlukları aynı, sayılar ve doğru-yanlış değerleri birebir aynı olur;
// metinler çevrilir, bu yüzden yalnızca boş olmadıklarına bakılır.
// Dönen her satır bir farkın yolu ve nedenidir; boş liste, iki dosyanın uyumlu olduğu anlamına gelir.
export function translationDiff(base: unknown, other: unknown, path = ''): string[] {
  const at = path || '/';
  const kind = (v: unknown) => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v);
  if (kind(base) !== kind(other)) return [`${at}: tür farklı, ${kind(base)} ve ${kind(other)}`];
  if (Array.isArray(base) && Array.isArray(other)) {
    if (base.length !== other.length) return [`${at}: liste uzunluğu farklı, ${base.length} ve ${other.length}`];
    return base.flatMap((v, i) => translationDiff(v, other[i], `${path}/${i}`));
  }
  if (typeof base === 'object' && base !== null && typeof other === 'object' && other !== null) {
    const a = base as Record<string, unknown>;
    const b = other as Record<string, unknown>;
    const missing = Object.keys(a)
      .filter((k) => !(k in b))
      .map((k) => `${path}/${k}: çeviride yok`);
    const extra = Object.keys(b)
      .filter((k) => !(k in a))
      .map((k) => `${path}/${k}: ana dilde yok`);
    const nested = Object.keys(a)
      .filter((k) => k in b)
      .flatMap((k) => translationDiff(a[k], b[k], `${path}/${k}`));
    return [...missing, ...extra, ...nested];
  }
  if (typeof base === 'string') return (other as string).trim() === '' && base.trim() !== '' ? [`${at}: çeviri boş`] : [];
  return Object.is(base, other) ? [] : [`${at}: değer farklı, ${String(base)} ve ${String(other)}`];
}
