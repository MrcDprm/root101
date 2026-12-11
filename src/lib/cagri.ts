import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Sistem çağrıları. Program write gibi bir libc işlevini çağırır. libc çağrının numarasını rax'a, argümanları rdi, rsi
// ve rdx'e koyar ve syscall komutunu çalıştırır. İşlemci çekirdek kipine geçer, çekirdek sistem çağrısı tablosunda
// rax'taki numaranın satırına bakar ve o işlevi çalıştırır. İşlev argümanları denetler, işi yapar ya da hata koduyla
// döner. Sonuç rax'tadır; sysret kullanıcı kipine döner. Sonuç eksi ise libc errno'yu ayarlar ve -1 döner.
//
// Numaralar Linux x86-64'tür. glibc'nin open işlevi bugün openat sistem çağrısını kullanır.

export const CALLS = ['write', 'getpid', 'gizli', 'yok', 'kotu'] as const;
export type Call = (typeof CALLS)[number];
export const USERS = ['normal', 'root'] as const;
export type User = (typeof USERS)[number];
export const UID: Readonly<Record<User, number>> = { normal: 1000, root: 0 };

export const SYSCALLS = ['read', 'write', 'getpid', 'openat'] as const;
export type Syscall = (typeof SYSCALLS)[number];
export const NUMBER: Readonly<Record<Syscall, number>> = { read: 0, write: 1, getpid: 39, openat: 257 };
export const SYSCALL_OF: Readonly<Record<Call, Syscall>> = { write: 'write', kotu: 'write', getpid: 'getpid', gizli: 'openat', yok: 'openat' };
// Programdaki satır; kısa tutulur ki telefonda da sığsın.
export const SOURCE: Readonly<Record<Call, string>> = {
  write: 'write(1, "merhaba", 7)',
  kotu: 'write(9, "merhaba", 7)',
  getpid: 'getpid()',
  gizli: 'open("/etc/shadow", 0)',
  yok: 'open("/tmp/yok.txt", 0)',
};
// Yazmaçlar: rax'ta numara, sonra sırayla argümanlar. openat'in ilk argümanı AT_FDCWD, yani -100'dür.
export const REGISTERS: Readonly<Record<Call, readonly (readonly [string, string])[]>> = {
  write: [
    ['rax', '1'],
    ['rdi', '1'],
    ['rsi', '0x402010'],
    ['rdx', '7'],
  ],
  kotu: [
    ['rax', '1'],
    ['rdi', '9'],
    ['rsi', '0x402010'],
    ['rdx', '7'],
  ],
  getpid: [['rax', '39']],
  gizli: [
    ['rax', '257'],
    ['rdi', '-100'],
    ['rsi', '0x402018'],
    ['rdx', '0'],
  ],
  yok: [
    ['rax', '257'],
    ['rdi', '-100'],
    ['rsi', '0x402028'],
    ['rdx', '0'],
  ],
};
export const PID = 4242;
export const ERRNO = { EACCES: 13, ENOENT: 2, EBADF: 9 } as const;
export type Errno = keyof typeof ERRNO;

export type CheckId = 'fd' | 'tampon' | 'dosya' | 'izin';
export const CHECKS: Readonly<Record<Syscall, readonly CheckId[]>> = { read: ['fd', 'tampon'], write: ['fd', 'tampon'], getpid: [], openat: ['dosya', 'izin'] };

export interface Params {
  readonly call: Call;
  readonly user: User;
}
export const ALL_PARAMS: readonly Params[] = USERS.flatMap((user) => CALLS.map((call) => ({ call, user })));

export type Kind = 'yazildi' | 'pid' | 'acildi' | Errno;
export interface Outcome {
  readonly kind: Kind;
  // Çekirdeğin rax'a koyduğu değer; hatada eksi hata kodu.
  readonly rax: number;
  // Programın gördüğü dönüş değeri; hatada -1.
  readonly ret: number;
  readonly errno: Errno | null;
  // Denetimlerin sonucu; ilk başarısız denetimde durulur.
  readonly checks: readonly { readonly id: CheckId; readonly ok: boolean }[];
  // Açılan dosyaya verilen yeni tanıtıcı.
  readonly newFd: number | null;
}
// Sürecin açık tanıtıcıları 0, 1 ve 2'dir; yeni açılan dosya ilk boş numarayı, 3'ü alır.
export const OPEN_FDS = [0, 1, 2] as const;
export function outcome(p: Params): Outcome {
  const fail = (checks: Outcome['checks'], errno: Errno): Outcome => ({ kind: errno, rax: -ERRNO[errno], ret: -1, errno, checks, newFd: null });
  switch (p.call) {
    case 'write':
      return { kind: 'yazildi', rax: 7, ret: 7, errno: null, checks: [{ id: 'fd', ok: true }, { id: 'tampon', ok: true }], newFd: null };
    case 'kotu':
      return fail([{ id: 'fd', ok: false }], 'EBADF');
    case 'getpid':
      return { kind: 'pid', rax: PID, ret: PID, errno: null, checks: [], newFd: null };
    case 'yok':
      return fail([{ id: 'dosya', ok: false }], 'ENOENT');
    case 'gizli':
      // /etc/shadow yalnız root'a okunur; root izin denetimini aşar.
      if (p.user === 'root') return { kind: 'acildi', rax: 3, ret: 3, errno: null, checks: [{ id: 'dosya', ok: true }, { id: 'izin', ok: true }], newFd: 3 };
      return fail([{ id: 'dosya', ok: true }, { id: 'izin', ok: false }], 'EACCES');
  }
}

export type Show = 'bos' | 'cagri';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
  // Adımın oynattığı ilerleyiş aralığı, 0 ile 6 arası: çağrı, yazmaçlar, geçiş, tablo, denetim ve dönüş.
  readonly from: number;
  readonly to: number;
}
const WRITE: Params = { call: 'write', user: 'normal' };
const phase = (id: string, k: number): Stage => ({ id, show: 'cagri', p: WRITE, from: k, to: k + 1 });
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: WRITE, from: 0, to: 0 },
  phase('cagri', 0),
  phase('yazmaclar', 1),
  phase('gecis', 2),
  phase('tablo', 3),
  phase('denetim', 4),
  phase('donus', 5),
  { id: 'hata', show: 'cagri', p: { call: 'gizli', user: 'normal' }, from: 0, to: 6 },
  { id: 'root', show: 'cagri', p: { call: 'gizli', user: 'root' }, from: 0, to: 6 },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'bos', p, from: 0, to: 0 },
  { id: 'cagri', show: 'cagri', p, from: 0, to: 6 },
];

export const STEP_MS = 5000;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export const FADE = 0.12;
export interface Frame {
  readonly step: number;
  readonly stage: Stage;
  readonly fade: number;
  readonly q: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export function frameAt(stages: readonly Stage[], now: number): Frame {
  const last = stages.length - 1;
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), last);
  const r = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = stages[step] as Stage;
  if (step === 0) return { step, stage, fade: 1, q: 1 };
  return { step, stage, fade: clamp01(r / FADE), q: clamp01((r - FADE) / (0.95 - FADE)) };
}

// Sahne o anda neyi gösterir. Her evre bir önceki adımın bittiği yerden başlar; bu yüzden eşikler katı büyüktür.
export function visible(stage: Stage, q: number) {
  const on = stage.show === 'cagri';
  const pos = on ? stage.from + (stage.to - stage.from) * q : 0;
  const o = outcome(stage.p);
  const regs = REGISTERS[stage.p.call].length;
  const evaluated = o.checks.length;
  return {
    pos,
    callLit: on && pos < 2,
    // Yazmaçlar birer birer dolar.
    regs: !on || pos <= 1 ? 0 : Math.min(regs, Math.ceil(((pos - 1) / 0.8) * regs)),
    // syscall okunun ilerleyişi; geçişte soldan sağa.
    go: on && pos > 2 && pos < 3 ? clamp01((pos - 2) / 0.6) : null,
    kernel: on && pos >= 2.6 && pos < 5.5,
    row: on && pos >= 3.4,
    fn: on && pos >= 3.7,
    checks: !on || pos <= 4 ? 0 : Math.min(evaluated, Math.ceil(((pos - 4) / 0.7) * evaluated)),
    result: on && pos >= 4.8,
    back: on && pos > 5 && pos < 5.8 ? clamp01((pos - 5) / 0.5) : null,
    raxResult: on && pos >= 5.5,
    returned: on && pos >= 5.7,
  };
}

export type Box = readonly [number, number, number, number];
export interface CagriLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Solda kullanıcı alanı: program, yazmaçlar ve tanıtıcılar. Sağda çekirdek: tablo ve çekirdek işlevi.
  readonly userCol: Box;
  readonly kernelCol: Box;
  readonly headerY: number;
  readonly program: Box;
  readonly regs: Box;
  readonly fds: Box;
  readonly table: Box;
  readonly fn: Box;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const CAGRI_WIDE: CagriLayout = {
  width: 600,
  height: 400,
  font: 13,
  userCol: [6, 298, 6, 366],
  kernelCol: [302, 594, 6, 366],
  headerY: 22,
  program: [14, 290, 32, 132],
  regs: [14, 290, 144, 262],
  fds: [14, 290, 274, 358],
  table: [310, 586, 32, 150],
  fn: [310, 586, 162, 358],
  lineH: 21,
  pad: 12,
  footY: 388,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const CAGRI_NARROW: CagriLayout = {
  width: 400,
  height: 290,
  font: 11,
  userCol: [4, 199, 4, 268],
  kernelCol: [201, 396, 4, 268],
  headerY: 15,
  program: [8, 195, 22, 96],
  regs: [8, 195, 104, 194],
  fds: [8, 195, 202, 262],
  table: [205, 392, 22, 112],
  fn: [205, 392, 120, 262],
  lineH: 16,
  pad: 8,
  footY: 281,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: CagriLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;

// Deneyin adım metni; anahtarlar src/i18n/cagri-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const o = outcome(p);
  const sc = SYSCALL_OF[p.call];
  const vars = { u: UID[p.user], c: `@c-${p.call}`, s: sc, n: NUMBER[sc], r: o.rax, e: o.errno ?? '' };
  if (stage.show === 'bos') return { title: part('b-hazir'), body: [part(`hazir-${p.user}`, vars)] };
  // Argümanı olmayan çağrıda, getpid'de, yalnız rax dolar.
  const path = REGISTERS[p.call].length > 1 ? 'yol' : 'yol-arg-yok';
  return { title: part('b-cagri'), body: [part(path, vars), part(`r-${o.kind}`, vars), part(o.errno ? 'donus-hata' : 'donus', vars)] };
}

export interface CagriLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): CagriLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
