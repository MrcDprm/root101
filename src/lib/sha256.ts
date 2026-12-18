// SHA-256 ve HMAC-SHA256, FIPS 180-4 ve RFC 2104'e göre. Sahne her karede eşzamanlı hesap istediği için tarayıcının
// asenkron Web Crypto'su yerine burada yazıldı; testler Node'un crypto modülüyle karşılaştırır.

const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
const H0 = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];

const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export function sha256(data: readonly number[]): number[] {
  // Doldurma: bir 1 biti, sıfırlar ve 64 bitlik uzunluk; toplam 64 baytın katı olur.
  const bitLen = data.length * 8;
  const msg = [...data, 0x80];
  while (msg.length % 64 !== 56) msg.push(0);
  for (let i = 7; i >= 0; i--) msg.push(i >= 4 ? Math.floor(bitLen / 2 ** (8 * i)) & 0xff : (bitLen >>> (8 * i)) & 0xff);
  const h = [...H0];
  const w = new Array<number>(64);
  for (let off = 0; off < msg.length; off += 64) {
    for (let t = 0; t < 16; t++) w[t] = ((msg[off + 4 * t]! << 24) | (msg[off + 4 * t + 1]! << 16) | (msg[off + 4 * t + 2]! << 8) | msg[off + 4 * t + 3]!) >>> 0;
    for (let t = 16; t < 64; t++) {
      const x = w[t - 15]!;
      const y = w[t - 2]!;
      const s0 = rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3);
      const s1 = rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10);
      w[t] = (w[t - 16]! + s0 + w[t - 7]! + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h as [number, number, number, number, number, number, number, number];
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[t]! + w[t]!) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    [a, b, c, d, e, f, g, hh].forEach((x, i) => (h[i] = (h[i]! + x) >>> 0));
  }
  return h.flatMap((x) => [x >>> 24, (x >>> 16) & 0xff, (x >>> 8) & 0xff, x & 0xff]);
}

// HMAC: anahtar 64 bayta tamamlanır; iç özet anahtar XOR 0x36 ile mesajın, dış özet anahtar XOR 0x5c ile iç özetin
// özetidir. Dış katman, H(anahtar || mesaj) yapısındaki uzunluk uzatma saldırısını kapatır.
export function hmacSha256(key: readonly number[], data: readonly number[]): number[] {
  const k = key.length > 64 ? sha256(key) : [...key];
  while (k.length < 64) k.push(0);
  const inner = sha256([...k.map((x) => x ^ 0x36), ...data]);
  return sha256([...k.map((x) => x ^ 0x5c), ...inner]);
}

export const utf8 = (s: string) => [...new TextEncoder().encode(s)];
export const hexOf = (bs: readonly number[]) => bs.map((b) => b.toString(16).padStart(2, '0')).join('');
// İki bayt dizisinin kaç bitinin farklı olduğu.
export const bitDiff = (a: readonly number[], b: readonly number[]) =>
  a.reduce((n, x, i) => {
    let v = x ^ (b[i] ?? 0);
    while (v) {
      n += v & 1;
      v >>>= 1;
    }
    return n;
  }, 0);
