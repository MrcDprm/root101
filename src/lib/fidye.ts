import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';
import { hexOf, sha256, utf8 } from './sha256.ts';

// Fidye yazılımı saldırısı. Dosyalar hızlı bir simetrik anahtarla şifrelenir, o anahtar da saldırganın RSA açık
// anahtarıyla kilitlenir; açan özel anahtar yalnız saldırgandadır. Saldırgan şifrelemeden önce ulaşabildiği yedekleri
// arar: sunucuya bağlı yedek de şifrelenir, ayrı yerde ve çevrimdışı duran yedek kalır. Çift şantajda veri önce dışarı
// kopyalanır; yedek dosyaları geri getirir, ama sızan kopyayı geri almaz. Şifreli içerik AES'in çıktısı yerine, aynı
// rolü gören kısa bir anahtar dizisiyle gösterilir.

export const BACKUPS = ['yok', 'bagli', 'ayri'] as const;
export type Backup = (typeof BACKUPS)[number];
export const ATTACKS = ['sifre', 'cift'] as const;
export type Attack = (typeof ATTACKS)[number];
export type Params = { readonly yedek: Backup; readonly saldiri: Attack };
export const ALL_PARAMS: readonly Params[] = BACKUPS.flatMap((yedek) => ATTACKS.map((saldiri) => ({ yedek, saldiri })));

export const FILES = [
  { id: 'bordro', head: 'Ocak' },
  { id: 'musteri', head: 'Ali ' },
  { id: 'proje', head: 'Plan' },
  { id: 'fatura', head: 'No 7' },
] as const;
export const DOC = 'fatura.docm';
const KEY = sha256(utf8('fidye yazılımının ürettiği dosya anahtarı'));
export const KEY_HEAD = hexOf(KEY).slice(0, 8);
// Dosyanın ilk dört baytı: açık hali ve anahtardan türeyen diziyle XOR'lanmış hali. Aynı işlem iki yönde de çalışır.
export const crypt = (bytes: readonly number[], file: number) => {
  const stream = sha256([...KEY, file]);
  return bytes.map((b, i) => b ^ stream[i]!);
};
export const plainOf = (i: number) => utf8(FILES[i]!.head);
export const cipherOf = (i: number) => crypt(plainOf(i), i);
const spaced = (bytes: readonly number[]) => bytes.map((b) => b.toString(16).padStart(2, '0')).join(' ');

export type Kind = 'giris' | 'sizdir' | 'yedek' | 'sifrele' | 'not' | 'kurtar';
export interface Step {
  readonly kind: Kind;
  // Bu adımdan sonra asıl dosyaların ve yedeğin hali; yedek yoksa null.
  readonly files: 'acik' | 'sifreli';
  readonly backup: 'acik' | 'sifreli' | null;
  readonly leaked: boolean;
}
export function simulate(p: Params): Step[] {
  let files: Step['files'] = 'acik';
  let backup: Step['backup'] = p.yedek === 'yok' ? null : 'acik';
  let leaked = false;
  const kinds: Kind[] = ['giris', ...(p.saldiri === 'cift' ? (['sizdir'] as const) : []), 'yedek', 'sifrele', 'not', 'kurtar'];
  return kinds.map((kind) => {
    if (kind === 'sizdir') leaked = true;
    if (kind === 'sifrele') {
      files = 'sifreli';
      // Sunucunun yazabildiği disk, fidye yazılımının da yazabildiği disktir.
      if (p.yedek === 'bagli') backup = 'sifreli';
    }
    if (kind === 'kurtar' && backup === 'acik') files = 'acik';
    return { kind, files, backup, leaked };
  });
}
export type Outcome = 'kayip' | 'kayipsizdi' | 'geri' | 'gerisizdi';
export function outcomeOf(p: Params): Outcome {
  const end = simulate(p).at(-1)!;
  if (end.files === 'acik') return end.leaked ? 'gerisizdi' : 'geri';
  return end.leaked ? 'kayipsizdi' : 'kayip';
}

const P = (yedek: Backup, saldiri: Attack): Params => ({ yedek, saldiri });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('bagli', 'sifre') },
  { id: 'bagli', show: 'calisma', p: P('bagli', 'sifre') },
  { id: 'ayri', show: 'calisma', p: P('ayri', 'sifre') },
  { id: 'cift', show: 'calisma', p: P('ayri', 'cift') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = () => ({ n: FILES.length, d: DOC });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', vars()), part(`hazir-${p.yedek}`), part(`hazir-${p.saldiri}`)] };
  return { title: part('b-calisma'), body: [part(`sonuc-${p.yedek}`, vars()), part(`sonuc-${p.saldiri}`, vars())] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function markOf(x: Step, p: Params): Mark {
  switch (x.kind) {
    case 'giris':
      return 'miss';
    case 'yedek':
      return p.yedek === 'ayri' ? 'ok' : 'miss';
    case 'kurtar':
      return x.files === 'acik' ? 'ok' : 'trap';
    default:
      return 'trap';
  }
}

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const curMark = cur === null ? null : markOf(cur, p);
  const files = cur?.files ?? 'acik';
  const backup = cur === null ? (p.yedek === 'yok' ? null : 'acik') : cur.backup;
  const leaked = cur?.leaked ?? false;
  const encrypted = s.slice(0, k).some((x) => x.kind === 'sifrele');
  const total = FILES.length;

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'fidye.baslik' };
    if (cur === null) return { title, op: { key: 'fidye.bekliyor' }, fields: [field({ key: 'fidye.alan.giris' }, DOC, 0)], result: null, mark: null };
    const reach = p.yedek === 'bagli' ? total : 0;
    const value: Record<Kind, string> = { giris: DOC, sizdir: `${total}`, yedek: `${reach}`, sifrele: KEY_HEAD, not: '2 BTC', kurtar: `${cur.files === 'acik' ? total : 0} / ${total}` };
    const detail = cur.kind === 'yedek' ? `.${p.yedek}` : cur.kind === 'kurtar' ? `.${cur.files}` : '';
    return { title, op: { key: `fidye.op.${cur.kind}` }, fields: [field({ key: `fidye.alan.${cur.kind}` }, value[cur.kind], cur.kind === 'sifrele' ? 1 : 0)], result: { key: `fidye.sonuc.${cur.kind}${detail}` }, mark: curMark };
  };

  // Bu adımda bakılan kopya: asıl dosyalar, yedek ya da saldırgandaki kopya.
  const hit = cur === null ? null : cur.kind === 'sizdir' ? 2 : cur.kind === 'yedek' || cur.kind === 'kurtar' ? 1 : 0;
  const content = (state: 'acik' | 'sifreli', i: number) => spaced(state === 'acik' ? plainOf(i) : cipherOf(i));
  const row = (state: 'acik' | 'sifreli' | null, owner: number, mark: Mark): MemCell[] =>
    FILES.map((_, i) => (state === null ? { w: 1, text: '', owner: null, mark: null } : { w: 1, text: content(state, i), owner: state === 'sifreli' ? 3 : owner, mark }));
  const fileMark: Mark = cur?.kind === 'sifrele' || (done && files === 'sifreli') ? 'trap' : done ? 'ok' : null;
  const backupMark: Mark = backup === 'sifreli' && (cur?.kind === 'sifrele' || done) ? 'trap' : backup === 'acik' && (cur?.kind === 'yedek' || cur?.kind === 'kurtar') && p.yedek === 'ayri' ? 'ok' : null;

  return {
    owners: ['0', 'dosya', 'yedek', 'saldirgan'],
    addr: addr(),
    mmu: {
      title: { key: 'fidye.tablo' },
      cols: [{ key: 'fidye.kopya' }, { key: 'fidye.yer' }, { key: 'fidye.durum' }],
      rows: [
        [{ key: 'fidye.asil' }, { key: 'fidye.sunucu' }, { key: `fidye.hal.${files}` }],
        [{ key: 'fidye.yedek' }, { key: `fidye.yerler.${p.yedek}` }, backup === null ? '-' : { key: `fidye.hal.${backup}` }],
        [{ key: 'fidye.sizan' }, { key: 'fidye.saldirganda' }, leaked ? { key: 'fidye.hal.acik' } : '-'],
      ],
      hit,
      mark: hit === null ? null : curMark,
      note: cur === null ? null : { key: `fidye.not.${p.yedek}` },
    },
    memory: {
      title: { key: 'fidye.bellek' },
      rows: [
        { label: { key: 'fidye.dosya' }, cells: FILES.map((f) => ({ w: 1, text: { key: `fidye.ad.${f.id}` }, owner: null, mark: null })) },
        { label: { key: 'fidye.asil' }, cells: row(files, 1, fileMark) },
        { label: { key: 'fidye.yedek' }, cells: row(backup, 2, backupMark) },
        { label: { key: 'fidye.anahtar' }, cells: [{ w: total, text: { key: `fidye.kilit.${encrypted ? 'kilitli' : 'yok'}` }, owner: encrypted ? 3 : null, mark: null }] },
      ],
    },
    trace: {
      slots: s.length,
      items: s.slice(0, k).map((x) => ({ text: { key: `fidye.chip.${x.kind}` }, mark: markOf(x, p) })),
      stats: cur === null ? [] : [{ key: 'fidye.sayac', vars: { n: files === 'acik' ? total : 0, t: total } }],
    },
    time: k,
    event: cur === null ? null : { key: `fidye.ev.${cur.kind}${cur.kind === 'yedek' ? `.${p.yedek}` : cur.kind === 'sifrele' ? `.${p.yedek === 'bagli' ? 'ikisi' : 'asil'}` : cur.kind === 'kurtar' ? `.${cur.files}` : ''}`, vars: { d: DOC } },
    summary: done ? { key: `fidye.bitti.${outcomeOf(p)}` } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const fidyeDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'yedek', options: BACKUPS },
    { key: 'saldiri', options: ATTACKS },
  ],
  cell: cellOf,
};
