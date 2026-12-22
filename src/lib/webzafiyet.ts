import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// İki web zafiyeti, aynı hata: kullanıcının yazdığı veri bir kod metnine eklenir ve onu okuyan taraf veriyi koddan
// ayıramaz. SQL injection'da okuyan veritabanı, XSS'te ziyaretçinin tarayıcısıdır. Kalıp süzgeci yalnız bildiği
// yazılışları siler. Doğru çözüm veriyi veri olarak tutar: SQL'de parametre, HTML'de kaçışlama. Sorgu ve sayfa gerçekten
// kurulur ve küçük bir okuyucuyla yorumlanır; sonuç oradan çıkar.

export const ATTACKS = ['sql', 'xss'] as const;
export type Attack = (typeof ATTACKS)[number];
export const DEFENSES = ['yok', 'suzgec', 'dogru'] as const;
export type Defense = (typeof DEFENSES)[number];
export type Params = { readonly saldiri: Attack; readonly savunma: Defense };
export const ALL_PARAMS: readonly Params[] = ATTACKS.flatMap((saldiri) => DEFENSES.map((savunma) => ({ saldiri, savunma })));

export const USER = { ad: 'ali', parola: 'k7Pz' } as const;
export const COOKIE = 'oturum=7f3a';
export const INPUT: Record<Attack, string> = { sql: "ali'--", xss: '<img src=x onerror=yolla>' };
export const TYPED_PASSWORD = 'x';
export const PATTERNS = ['OR 1=1', '<script>'] as const;
export const filterInput = (text: string) => PATTERNS.reduce((t, pattern) => t.split(pattern).join(''), text);
export const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// Kurulan metnin parçaları: programın yazdığı, girdiden gelip veri kalan, girdiden gelip kod sayılan, yoruma düşen.
export type Role = 'program' | 'veri' | 'kod' | 'yorum';
export interface Piece {
  readonly text: string;
  readonly role: Role;
}
const received = (p: Params) => (p.savunma === 'suzgec' ? filterInput(INPUT[p.saldiri]) : INPUT[p.saldiri]);

const SQL_HEAD = "SELECT * FROM uye WHERE ad='";
const SQL_TAIL = `' AND parola='${TYPED_PASSWORD}'`;
export const PARAM_QUERY = 'SELECT * FROM uye WHERE ad=? AND parola=?';
// Birleştirilmiş sorguyu baştan sona okur: tırnak içi veri, dışı kod, tırnak dışındaki iki çizgiden sonrası yorumdur.
export function readSql(query: string, from: number, to: number): { pieces: Piece[]; code: string } {
  const roles: Role[] = [];
  let inText = false;
  // Yorumun başladığı yer; yorum yoksa sorgunun sonu.
  let end = query.length;
  for (let i = 0; i < query.length; i++) {
    const own = i >= from && i < to;
    if (!inText && i < end && query.startsWith('--', i)) end = i;
    const comment = i >= end;
    const quote = !comment && query[i] === "'";
    if (quote) inText = !inText;
    roles.push(!own ? (comment ? 'yorum' : 'program') : inText && !quote ? 'veri' : 'kod');
  }
  const pieces: { text: string; role: Role }[] = [];
  roles.forEach((role, i) => {
    const last = pieces.at(-1);
    if (last?.role === role) last.text += query[i];
    else pieces.push({ text: query[i]!, role });
  });
  return { pieces, code: query.slice(0, end) };
}
// WHERE koşullarını sütun ve değer çiftlerine ayırır; yalnız bu dersteki sorgu biçimini tanır.
const conditions = (code: string) => [...code.matchAll(/(ad|parola)='([^']*)'/g)].map((m) => [m[1] as keyof typeof USER, m[2]!] as const);

export interface Result {
  readonly built: string;
  readonly pieces: readonly Piece[];
  // SQL'de dönen üye satırı sayısı, XSS'te çalışan betik sayısı.
  readonly hits: number;
}
export function run(p: Params): Result {
  const text = received(p);
  if (p.saldiri === 'sql') {
    if (p.savunma === 'dogru') {
      const given: Record<keyof typeof USER, string> = { ad: text, parola: TYPED_PASSWORD };
      const hits = given.ad === USER.ad && given.parola === USER.parola ? 1 : 0;
      return { built: PARAM_QUERY, pieces: [{ text: PARAM_QUERY, role: 'program' }, { text, role: 'veri' }, { text: TYPED_PASSWORD, role: 'veri' }], hits };
    }
    const built = SQL_HEAD + text + SQL_TAIL;
    const { pieces, code } = readSql(built, SQL_HEAD.length, SQL_HEAD.length + text.length);
    const hits = conditions(code).every(([col, value]) => USER[col] === value) ? 1 : 0;
    return { built, pieces, hits };
  }
  const body = p.savunma === 'dogru' ? escapeHtml(text) : text;
  const built = `<p>${body}</p>`;
  // Tarayıcı etiketleri arar; olmayan resmi yükleyemeyince onerror'daki betiği çalıştırır.
  const hits = [...body.matchAll(/<img\s([^>]*)>/g)].filter((m) => /\bonerror=/.test(m[1]!)).length;
  return { built, pieces: [{ text: '<p>', role: 'program' }, { text: body, role: hits > 0 ? 'kod' : 'veri' }, { text: '</p>', role: 'program' }], hits };
}
export type Outcome = 'girdi' | 'giremedi' | 'cerez' | 'yazi';
export function outcomeOf(p: Params): Outcome {
  const hit = run(p).hits > 0;
  return p.saldiri === 'sql' ? (hit ? 'girdi' : 'giremedi') : hit ? 'cerez' : 'yazi';
}
export type Kind = 'gonder' | 'isle' | 'kur' | 'yorumla' | 'sonuc';
export const KINDS: readonly Kind[] = ['gonder', 'isle', 'kur', 'yorumla', 'sonuc'];

const P = (saldiri: Attack, savunma: Defense): Params => ({ saldiri, savunma });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('sql', 'yok') },
  { id: 'sql', show: 'calisma', p: P('sql', 'yok') },
  { id: 'parametre', show: 'calisma', p: P('sql', 'dogru') },
  { id: 'xss', show: 'calisma', p: P('xss', 'yok') },
  { id: 'suzgec', show: 'calisma', p: P('xss', 'suzgec') },
  { id: 'kacis', show: 'calisma', p: P('xss', 'dogru') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => ({ i: INPUT[p.saldiri], q: run(p).built, c: COOKIE });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part(`hazir-${p.saldiri}`, v), part(p.savunma === 'dogru' ? `hazir-dogru-${p.saldiri}` : `hazir-${p.savunma}`)] };
  return { title: part('b-calisma'), body: [part(`sonuc-${p.saldiri}-${p.savunma}`, v)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Girdinin kod sayılması kırmızı, veri kalması yeşil; metnin kurulması ve işlenmesi tek başına nötrdür.
export function markOf(kind: Kind, p: Params): Mark {
  if (kind === 'gonder' || kind === 'isle' || kind === 'kur') return kind === 'isle' && p.savunma === 'dogru' ? 'ok' : null;
  return run(p).hits > 0 ? 'trap' : 'ok';
}

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const k = shownTicks(stage.show, KINDS.length, q);
  const cur = k > 0 ? KINDS[k - 1]! : null;
  const done = stage.show === 'calisma' && k === KINDS.length;
  const curMark = cur === null ? null : (markOf(cur, p) ?? 'new');
  const r = run(p);
  const sql = p.saldiri === 'sql';
  const o = outcomeOf(p);
  const read = k >= 4;

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const short = sql ? INPUT.sql : '<img … onerror=…>';
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: `web.baslik.${p.saldiri}` };
    const f = (name: string, value: string, tone: 0 | 1 | 2 = 0) => [field({ key: `web.alan.${name}` }, value, tone)];
    if (cur === null) return { title, op: { key: `web.bekliyor.${p.saldiri}` }, fields: f('girdi', '-'), result: null, mark: null };
    const op: Txt = { key: `web.op.${cur === 'isle' || cur === 'gonder' ? cur : `${cur}.${p.saldiri}`}` };
    if (cur === 'gonder') return { title, op, fields: f('girdi', short), result: { key: 'web.sonuc.gonder' }, mark: curMark };
    if (cur === 'isle') {
      const value = p.savunma === 'yok' ? '-' : p.savunma === 'suzgec' ? PATTERNS.join(', ') : sql ? '?' : '< → &lt;';
      return { title, op, fields: f(p.savunma === 'dogru' ? `dogru.${p.saldiri}` : p.savunma, value, 1), result: { key: `web.sonuc.isle.${p.savunma}` }, mark: curMark };
    }
    if (cur === 'kur') return { title, op, fields: f('uzunluk', `${r.built.length}`, 1), result: { key: 'web.sonuc.kur' }, mark: curMark };
    if (cur === 'yorumla') return { title, op, fields: f('okuyan', sql ? 'SQL' : 'HTML', 2), result: { key: `web.sonuc.yorumla.${r.hits > 0 ? 'kod' : 'veri'}` }, mark: curMark };
    return { title, op, fields: sql ? f('satir', `${r.hits}`) : f('cerez', r.hits > 0 ? COOKIE : '-'), result: { key: `web.sonuc.${o}` }, mark: curMark };
  };

  // Girdinin parçaları ve okuyanın onlara verdiği anlam.
  const says = (key: string): Txt => ({ key: `web.anlam.${key}` });
  const meaning: Txt[][] =
    p.savunma === 'dogru'
      ? sql
        ? [[INPUT.sql, says('veri')]]
        : [['&lt;', says('kucuk')], ['img src=x onerror=…', says('veri')]]
      : sql
        ? [[USER.ad, says('veri')], ["'", says('kapat')], ['--', says('yorum')]]
        : [['<img', says('etiket')], ['src=x', says('resim')], ['onerror=yolla', says('betik')]];
  const attackRow = p.savunma === 'dogru' ? 0 : sql ? 1 : 2;

  const roleOwner: Record<Role, number | null> = { program: 1, veri: 3, kod: 3, yorum: null };
  const cellsOf = (pieces: readonly Piece[]): MemCell[] =>
    pieces.map((x) => ({ w: x.text.length + 1, text: x.text, owner: roleOwner[x.role], mark: read ? (x.role === 'kod' ? 'trap' : x.role === 'veri' ? 'ok' : null) : null }));
  const blank: MemCell[] = [{ w: 1, text: '', owner: null, mark: null }];

  return {
    owners: ['0', 'program', 'sonuc', 'girdi'],
    addr: addr(),
    mmu: {
      title: { key: 'web.tablo' },
      cols: [{ key: 'web.parca' }, { key: 'web.anlamAd' }],
      rows: read ? meaning : meaning.map((row) => [row[0]!, '-']),
      hit: read ? attackRow : null,
      mark: read ? curMark : null,
      note: cur === null ? null : { key: `web.not.${p.savunma === 'dogru' ? `dogru.${p.saldiri}` : p.savunma}` },
    },
    memory: {
      title: { key: `web.bellek.${p.saldiri}` },
      rows: [
        { label: { key: 'web.girdi' }, cells: k >= 1 ? [{ w: 1, text: INPUT[p.saldiri], owner: 3, mark: cur === 'gonder' ? 'new' : null }] : blank },
        { label: { key: `web.metin.${p.saldiri}` }, cells: k >= 3 ? cellsOf(r.pieces) : blank },
        { label: { key: 'web.sonucAd' }, cells: k >= 5 ? [{ w: 1, text: { key: `web.son.${o}`, vars: { c: COOKIE } }, owner: 2, mark: curMark }] : blank },
      ],
    },
    trace: {
      slots: KINDS.length,
      items: KINDS.slice(0, k).map((x) => ({ text: { key: `web.chip.${x}` }, mark: markOf(x, p) })),
      stats: cur === null ? [] : [{ key: 'web.sayac', vars: { n: read ? r.pieces.filter((x) => x.role === 'kod').reduce((a, x) => a + x.text.length, 0) : 0 } }],
    },
    time: k,
    event: cur === null ? null : { key: `web.ev.${cur}.${cur === 'gonder' ? p.saldiri : cur === 'isle' ? (p.savunma === 'dogru' ? `dogru.${p.saldiri}` : p.savunma) : cur === 'kur' ? `${p.saldiri}.${p.savunma === 'dogru' ? 'ayri' : 'ekli'}` : o}` },
    summary: done ? { key: `web.bitti.${o}` } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const webZafiyetDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'saldiri', options: ATTACKS },
    { key: 'savunma', options: DEFENSES },
  ],
  cell: cellOf,
};
