// IPv6 adresleri: 128 bit, 16 bitlik sekiz grup halinde onaltılık yazılır.
// Kısa yazım RFC 5952'ye göredir: baştaki sıfırlar atılır, en uzun sıfır grubu dizisi :: olur,
// eşitlikte soldaki seçilir, tek bir sıfır grubu :: yapılmaz ve harfler küçük yazılır.

// Grupların sayısal değerleri; geçersiz yazımda null.
export function parseIpv6(text: string): number[] | null {
  const t = text.trim().toLowerCase();
  if (!/^[0-9a-f:]+$/.test(t) || t.includes(':::')) return null;
  const halves = t.split('::');
  if (halves.length > 2) return null;
  const groupsOf = (s: string) => (s === '' ? [] : s.split(':'));
  const head = groupsOf(halves[0] ?? '');
  const tail = halves.length === 2 ? groupsOf(halves[1] ?? '') : [];
  if ([...head, ...tail].some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  return [...head, ...Array.from({ length: halves.length === 2 ? missing : 0 }, () => '0'), ...tail].map((g) => Number.parseInt(g, 16));
}

export const groupsToBytes = (groups: readonly number[]): number[] => groups.flatMap((g) => [g >> 8, g & 255]);
export const bytesToGroups = (bytes: readonly number[]): number[] =>
  Array.from({ length: bytes.length / 2 }, (_, i) => ((bytes[2 * i] ?? 0) << 8) | (bytes[2 * i + 1] ?? 0));

// Uzun yazım: her grup dört haneli.
export const expandIpv6 = (groups: readonly number[]): string => groups.map((g) => g.toString(16).padStart(4, '0')).join(':');

// En uzun sıfır dizisi; iki ya da daha uzun olmalı, eşitlikte soldaki.
export function longestZeroRun(groups: readonly number[]): { start: number; length: number } | null {
  let best: { start: number; length: number } | null = null;
  for (let i = 0; i < groups.length; ) {
    if (groups[i] !== 0) {
      i++;
      continue;
    }
    let j = i;
    while (j < groups.length && groups[j] === 0) j++;
    if (j - i >= 2 && (!best || j - i > best.length)) best = { start: i, length: j - i };
    i = j;
  }
  return best;
}

export function compressIpv6(groups: readonly number[]): string {
  const hex = groups.map((g) => g.toString(16));
  const run = longestZeroRun(groups);
  if (!run) return hex.join(':');
  return `${hex.slice(0, run.start).join(':')}::${hex.slice(run.start + run.length).join(':')}`;
}
