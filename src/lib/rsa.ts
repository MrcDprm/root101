import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';
import { gcd, inverse } from './moduler.ts';

// RSA: alıcı iki asal seçer, n = p × q ve φ = (p - 1) × (q - 1) hesaplar. φ ile 1 dışında ortak böleni olmayan bir e seçer ve
// e × d mod φ = 1 olan d'yi bulur. n ve e açık anahtardır, d gizli anahtardır. Gönderen c = m^e mod n ile şifreler,
// alıcı m = c^d mod n ile çözer. Saldırgan yalnız n, e ve c'yi görür; n'yi çarpanlarına ayırabilirse φ'yi ve d'yi
// kendisi hesaplar. Benzetimde saldırgan n'yi küçük asallara sırayla böler; n büyüdükçe deneme sayısı artar.

export const SIZES = ['kucuk', 'buyuk'] as const;
export type Size = (typeof SIZES)[number];
export const ROLES = ['alici', 'saldirgan'] as const;
export type Role = (typeof ROLES)[number];
export type Params = { readonly boy: Size; readonly kim: Role };
export const ALL_PARAMS: readonly Params[] = SIZES.flatMap((boy) => ROLES.map((kim) => ({ boy, kim })));

// Asallar, açık üs ve mesaj.
export const KEYS: Readonly<Record<Size, { readonly p: number; readonly q: number; readonly e: number; readonly m: number }>> = {
  kucuk: { p: 5, q: 11, e: 3, m: 8 },
  buyuk: { p: 53, q: 61, e: 17, m: 42 },
};
// Büyük sayılarda taşma olmasın diye kare alıp çarparak, BigInt ile.
export function modPow(b: number, e: number, n: number): number {
  let r = 1n;
  let x = BigInt(b) % BigInt(n);
  let k = BigInt(e);
  const N = BigInt(n);
  while (k > 0n) {
    if (k & 1n) r = (r * x) % N;
    x = (x * x) % N;
    k >>= 1n;
  }
  return Number(r);
}
export interface Key {
  readonly p: number;
  readonly q: number;
  readonly n: number;
  readonly phi: number;
  readonly e: number;
  readonly d: number;
  readonly m: number;
  readonly c: number;
}
export function keyOf(boy: Size): Key {
  const { p, q, e, m } = KEYS[boy];
  const n = p * q;
  const phi = (p - 1) * (q - 1);
  const d = inverse(e, phi)!;
  return { p, q, n, phi, e, d, m, c: modPow(m, e, n) };
}
const isPrime = (x: number) => x > 1 && Array.from({ length: x - 2 }, (_, i) => i + 2).every((y) => x % y !== 0);
// Saldırganın denediği bölenler: küçükten büyüğe asallar, n'yi bölen ilk asala kadar.
export function trials(boy: Size): { t: number; r: number }[] {
  const { n } = keyOf(boy);
  const out: { t: number; r: number }[] = [];
  for (let t = 2; t * t <= n; t++) {
    if (!isPrime(t)) continue;
    out.push({ t, r: n % t });
    if (n % t === 0) break;
  }
  return out;
}

export type Step = { readonly kind: 'n' | 'phi' | 'e' | 'd' | 'sifre' | 'coz' } | { readonly kind: 'bol'; readonly t: number; readonly r: number };
export function simulate(p: Params): Step[] {
  if (p.kim === 'alici') return (['n', 'phi', 'e', 'd', 'sifre', 'coz'] as const).map((kind) => ({ kind }));
  return [{ kind: 'sifre' }, ...trials(p.boy).map((x): Step => ({ kind: 'bol', ...x })), { kind: 'phi' }, { kind: 'd' }, { kind: 'coz' }];
}
// Saldırganın n'yi çarpanlarına ayırana kadar yaptığı bölme sayısı.
export const tries = (boy: Size) => trials(boy).length;
export const decrypted = (boy: Size) => {
  const k = keyOf(boy);
  return modPow(k.c, k.d, k.n);
};

const P = (boy: Size, kim: Role): Params => ({ boy, kim });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('kucuk', 'alici') },
  { id: 'anahtar', show: 'calisma', p: P('kucuk', 'alici') },
  { id: 'kucuk', show: 'calisma', p: P('kucuk', 'saldirgan') },
  { id: 'buyuk', show: 'calisma', p: P('buyuk', 'saldirgan') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const k = keyOf(p.boy);
  const vars = { p: k.p, q: k.q, n: k.n, f: k.phi, e: k.e, d: k.d, m: k.m, c: k.c, t: tries(p.boy) };
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', vars), part(`hazir-${p.kim}`, vars)] };
  if (p.kim === 'alici') return { title: part('b-calisma'), body: [part('sonuc-alici', vars)] };
  return { title: part('b-calisma'), body: [part('sonuc-saldirgan', vars), part('sonuc-gercek')] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const key = keyOf(p.boy);
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const attack = p.kim === 'saldirgan';
  const has = (kind: Step['kind']) => shown.some((x) => x.kind === kind);
  const found = shown.find((x) => x.kind === 'bol' && x.r === 0);
  // Alıcının bildikleri: alıcı modunda adım adım, saldırgan modunda baştan.
  const known = (kind: Step['kind']) => attack || has(kind);
  const cell = (text: string, show: boolean, owner: number, mark: Mark = null): MemCell => ({ w: 1, text: show ? text : '', owner: show ? owner : null, mark: show ? mark : null });
  const now = (kind: Step['kind']) => cur?.kind === kind;
  const steal: Mark = 'trap';
  const ownerRow: MemCell[] = [
    cell(`p = ${key.p}`, known('n'), 1, !attack && now('n') ? 'new' : null),
    cell(`q = ${key.q}`, known('n'), 1, !attack && now('n') ? 'new' : null),
    cell(`φ = ${key.phi}`, known('phi'), 1, !attack && now('phi') ? 'new' : null),
    cell(`d = ${key.d}`, known('d'), 1, !attack && now('d') ? 'new' : null),
    cell(`m = ${key.m}`, !attack && has('coz'), 1, now('coz') ? 'ok' : null),
  ];
  const publicRow: MemCell[] = [
    cell(`n = ${key.n}`, known('n'), 2, !attack && now('n') ? 'new' : null),
    cell(`e = ${key.e}`, known('e'), 2, !attack && now('e') ? 'new' : null),
    cell(`c = ${key.c}`, has('sifre'), 2, now('sifre') ? 'new' : null),
  ];
  const attackRow: MemCell[] = [
    cell(`p = ${key.p}`, !!found, 3, cur === found ? steal : null),
    cell(`q = ${key.q}`, !!found, 3, cur === found ? steal : null),
    cell(`φ = ${key.phi}`, has('phi'), 3, now('phi') ? steal : null),
    cell(`d = ${key.d}`, has('d'), 3, now('d') ? steal : null),
    cell(`m = ${key.m}`, has('coz'), 3, now('coz') ? steal : null),
  ];

  // Anahtar tablosu: değer ve kimin bildiği.
  const rowsOf: { id: Step['kind']; name: string; value: number; secret: boolean }[] = [
    { id: 'n', name: 'n', value: key.n, secret: false },
    { id: 'e', name: 'e', value: key.e, secret: false },
    { id: 'phi', name: 'φ', value: key.phi, secret: true },
    { id: 'd', name: 'd', value: key.d, secret: true },
  ];
  const tableRows = rowsOf.filter((r) => known(r.id));
  const who = (r: (typeof rowsOf)[number]): Txt => (!r.secret ? { key: 'rsa.herkes' } : attack && has(r.id) ? { key: 'rsa.ikisi' } : { key: 'rsa.alici' });
  const hitRow = cur === null ? -1 : tableRows.findIndex((r) => r.id === cur.kind);
  const tries = shown.filter((x) => x.kind === 'bol').length;

  const addr = (): MemFrame['addr'] => {
    const base = { title: { key: 'rsa.baslik' } as Txt };
    if (cur === null) return { ...base, op: { key: `rsa.bekliyor.${p.kim}` }, fields: [{ name: 'n', value: attack ? String(key.n) : '?', tone: 0 }, { name: 'e', value: attack ? String(key.e) : '?', tone: 1 }], result: null, mark: null };
    const f = (name: Txt, value: number | string, tone: 0 | 1 | 2) => ({ name, value: String(value), tone });
    switch (cur.kind) {
      case 'n':
        return { ...base, op: { key: 'rsa.opN' }, fields: [f('p', key.p, 0), f('q', key.q, 1), f('n', key.n, 2)], result: { key: 'rsa.sonucN', vars: { p: key.p, q: key.q, n: key.n } }, mark: 'new' };
      case 'phi':
        return { ...base, op: { key: 'rsa.opPhi' }, fields: [f('p - 1', key.p - 1, 0), f('q - 1', key.q - 1, 1), f('φ', key.phi, 2)], result: { key: 'rsa.sonucPhi', vars: { f: key.phi } }, mark: attack ? 'trap' : 'new' };
      case 'e':
        return { ...base, op: { key: 'rsa.opE' }, fields: [f('e', key.e, 0), f('φ', key.phi, 1)], result: { key: 'rsa.sonucE', vars: { e: key.e, f: key.phi, g: gcd(key.e, key.phi) } }, mark: 'new' };
      case 'd':
        return { ...base, op: { key: 'rsa.opD' }, fields: [f('e', key.e, 0), f('d', key.d, 1), f('φ', key.phi, 2)], result: { key: 'rsa.sonucD', vars: { e: key.e, d: key.d, f: key.phi } }, mark: attack ? 'trap' : 'new' };
      case 'sifre':
        // Saldırgan mesajı görmez; yalnız şifreli hali ağdan geçer.
        return { ...base, op: `${attack ? '?' : key.m}^${key.e} mod ${key.n}`, fields: [f('m', attack ? '?' : key.m, 0), f('e', key.e, 1), f('c', key.c, 2)], result: { key: 'rsa.sonucC', vars: { c: key.c } }, mark: 'new' };
      case 'coz':
        return { ...base, op: `${key.c}^${key.d} mod ${key.n}`, fields: [f('c', key.c, 0), f('d', key.d, 1), f('m', key.m, 2)], result: { key: 'rsa.sonucM', vars: { m: key.m } }, mark: attack ? 'trap' : 'ok' };
      case 'bol':
        return {
          ...base,
          op: { key: 'rsa.opBol', vars: { n: key.n, t: cur.t } },
          fields: [f({ key: 'rsa.bolen' }, cur.t, 0), f({ key: 'rsa.kalan' }, cur.r, 1)],
          result: { key: cur.r === 0 ? 'rsa.sonucBulundu' : 'rsa.sonucBolmez', vars: { t: cur.t } },
          mark: cur.r === 0 ? 'trap' : 'miss',
        };
    }
  };
  const chip = (x: Step): { text: Txt; mark: Mark } => {
    if (x.kind === 'bol') return { text: String(x.t), mark: x.r === 0 ? 'trap' : 'miss' };
    const label = { n: 'n', phi: 'φ', e: 'e', d: 'd', sifre: 'c', coz: 'm' }[x.kind];
    return { text: label, mark: x.kind === 'coz' ? (attack ? 'trap' : 'ok') : attack && x.kind !== 'sifre' ? 'trap' : null };
  };
  const event = (): Txt | null => {
    if (cur === null) return null;
    const v = { p: key.p, q: key.q, n: key.n, f: key.phi, e: key.e, d: key.d, m: key.m, c: key.c, a: key.p - 1, b: key.q - 1 };
    if (cur.kind === 'bol') return cur.r === 0 ? { key: 'rsa.evBulundu', vars: { ...v, t: cur.t } } : { key: 'rsa.evBolmez', vars: { n: key.n, t: cur.t, r: cur.r } };
    const id = { n: 'evN', phi: 'evPhi', e: 'evE', d: 'evD', sifre: 'evC', coz: 'evM' }[cur.kind];
    return { key: `rsa.${id}${attack && cur.kind !== 'n' && cur.kind !== 'e' ? 'Saldirgan' : ''}`, vars: v };
  };

  return {
    owners: ['0', 'alici', 'acik', 'saldirgan'],
    addr: addr(),
    mmu: {
      title: { key: 'rsa.tablo' },
      cols: [{ key: 'rsa.ad' }, { key: 'rsa.deger' }, { key: 'rsa.kimde' }],
      rows: tableRows.map((r): Txt[] => [r.name, String(r.value), who(r)]),
      hit: hitRow >= 0 ? hitRow : null,
      mark: hitRow < 0 ? null : attack ? 'trap' : 'new',
      note: cur === null ? null : { key: attack ? (found ? 'rsa.notKirildi' : 'rsa.notSaldirgan') : 'rsa.notAlici' },
    },
    memory: {
      title: { key: attack ? 'rsa.bellekSaldirgan' : 'rsa.bellek' },
      rows: [
        { label: { key: 'rsa.aliciSatir' }, cells: ownerRow },
        { label: { key: 'rsa.acikSatir' }, cells: publicRow },
        ...(attack ? [{ label: { key: 'rsa.saldirganSatir' }, cells: attackRow }] : []),
      ],
    },
    trace: {
      slots: s.length,
      items: shown.map(chip),
      stats: k === 0 ? [] : [attack ? { key: 'rsa.sayacBol', vars: { t: tries } } : { key: 'rsa.sayac', vars: { k, s: s.length } }],
    },
    time: k,
    event: event(),
    summary: done ? (attack ? { key: 'rsa.bitti.saldirgan', vars: { t: tries, m: key.m } } : { key: 'rsa.bitti.alici', vars: { m: key.m } }) : null,
    done,
  };
}

export const cellOf = (p: Params): Said => (p.kim === 'alici' ? { key: 'cozdu' } : { key: 'kirdi', vars: { t: tries(p.boy) } });

export const rsaDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'boy', options: SIZES },
    { key: 'kim', options: ROLES },
  ],
  cell: cellOf,
};
