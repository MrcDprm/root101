import type { EntityState, SceneState } from '@root101/cekirdek';
import type { LedState, PacketSpec, ScreenMode, SceneSpec } from '@root101/cizim';

// Ağ sahnelerinde adımların değiştirdiği varlıklar. Her varlığın kind özelliği türünü söyler.
// packet:   bir kablo üstündeki paket; t=0 kablonun başladığı cihazda, t=1 switch portunda
// led:      switch'in bir portunun LED'i; port 1'den başlar
// screen:   dizüstü bilgisayarın ekran durumu
// mac:      switch MAC tablosunun bir satırı
// terminal: bir cihazın terminal paneli; satırlar \n ile ayrılır
// frame:    Wireshark panelinde gösterilen çerçeve; ref, konunun frames listesindeki ad
export type EntityKind = 'packet' | 'led' | 'screen' | 'mac' | 'terminal' | 'frame';

const str = (e: EntityState, k: string): string | undefined => (typeof e[k] === 'string' ? (e[k] as string) : undefined);
const num = (e: EntityState, k: string): number | undefined => (typeof e[k] === 'number' ? (e[k] as number) : undefined);
const ofKind = (frame: SceneState, kind: EntityKind) =>
  Object.entries(frame).filter(([, e]) => e.kind === kind) as [string, EntityState][];

const LED_STATES: readonly string[] = ['off', 'on', 'blink'];
const SCREEN_MODES: readonly string[] = ['idle', 'busy', 'done'];

// Sabit sahnenin üstüne o anki kareyi giydirir: paketler, LED'ler, ekranlar.
export function frameToScene(base: SceneSpec, frame: SceneState): SceneSpec {
  const packets: PacketSpec[] = ofKind(frame, 'packet').map(([id, e]) => {
    const label = str(e, 'label');
    return {
      id,
      cable: str(e, 'cable') ?? '',
      t: num(e, 't') ?? 0,
      color: str(e, 'color') ?? '#f2b134',
      scale: num(e, 'scale') ?? 1,
      opacity: num(e, 'opacity') ?? 1,
      ...(label ? { label } : {}),
    };
  });
  const leds = ofKind(frame, 'led');
  const screens = ofKind(frame, 'screen');
  const devices = base.devices.map((d) => {
    if (d.kind === 'switch') {
      const states: LedState[] = Array.from({ length: 8 }, () => 'off');
      for (const [, e] of leds) {
        const port = num(e, 'port');
        const state = str(e, 'state');
        if (str(e, 'device') === d.id && port && state && LED_STATES.includes(state)) states[port - 1] = state as LedState;
      }
      return { ...d, leds: states };
    }
    const screen = screens.find(([, e]) => str(e, 'device') === d.id)?.[1];
    const mode = screen && str(screen, 'mode');
    return mode && SCREEN_MODES.includes(mode) ? { ...d, screen: mode as ScreenMode } : d;
  });
  return { ...base, devices, packets };
}

export interface MacRow {
  readonly port: number;
  readonly mac: string;
  readonly device: string;
}

// Tablo satırı geçişin ortasında belirir, satırlar port sırasıyla dizilir.
export function macRows(frame: SceneState): MacRow[] {
  return ofKind(frame, 'mac')
    .filter(([, e]) => (num(e, 'opacity') ?? 1) >= 0.5)
    .map(([, e]) => ({ port: num(e, 'port') ?? 0, mac: str(e, 'mac') ?? '', device: str(e, 'device') ?? '' }))
    .sort((a, b) => a.port - b.port);
}

export interface TerminalView {
  readonly id: string;
  readonly title: string;
  readonly lines: string[];
  readonly highlight: number;
}

export function terminals(frame: SceneState): TerminalView[] {
  return ofKind(frame, 'terminal').map(([id, e]) => ({
    id,
    title: str(e, 'title') ?? '',
    lines: (str(e, 'text') ?? '').split('\n'),
    highlight: num(e, 'highlight') ?? -1,
  }));
}

// Wireshark panelinde o an gösterilen çerçevenin adı. Değişim geçişin ortasında olur.
export function currentFrameRef(frame: SceneState): string | undefined {
  const found = ofKind(frame, 'frame').find(([, e]) => (num(e, 'opacity') ?? 1) >= 0.5);
  return found ? str(found[1], 'ref') : undefined;
}

// Konu dosyasındaki hataları yakalar: bilinmeyen tür, olmayan kablo ya da cihaz, geçersiz değer.
export function validateFrame(base: SceneSpec, frame: SceneState, frameRefs: readonly string[] = []): string[] {
  const errors: string[] = [];
  const cables = new Set(base.cables.map((c) => c.id));
  const devices = new Set(base.devices.map((d) => d.id));
  for (const [id, e] of Object.entries(frame)) {
    const kind = str(e, 'kind');
    if (kind === 'packet') {
      if (!cables.has(str(e, 'cable') ?? '')) errors.push(`${id}: kablo yok`);
      const t = num(e, 't');
      if (t === undefined || t < 0 || t > 1) errors.push(`${id}: t 0 ile 1 arasında olmalı`);
      const ref = str(e, 'frame');
      if (ref !== undefined && !frameRefs.includes(ref)) errors.push(`${id}: çerçeve tanımı yok`);
    } else if (kind === 'led') {
      if (!devices.has(str(e, 'device') ?? '')) errors.push(`${id}: cihaz yok`);
      const port = num(e, 'port');
      if (!port || port < 1 || port > 8 || !Number.isInteger(port)) errors.push(`${id}: port 1 ile 8 arasında olmalı`);
      if (!LED_STATES.includes(str(e, 'state') ?? '')) errors.push(`${id}: LED durumu geçersiz`);
    } else if (kind === 'screen') {
      if (!devices.has(str(e, 'device') ?? '')) errors.push(`${id}: cihaz yok`);
      if (!SCREEN_MODES.includes(str(e, 'mode') ?? '')) errors.push(`${id}: ekran durumu geçersiz`);
    } else if (kind === 'mac') {
      if (!num(e, 'port') || !str(e, 'mac')) errors.push(`${id}: port ve mac gerekli`);
    } else if (kind === 'terminal') {
      if (str(e, 'text') === undefined) errors.push(`${id}: metin gerekli`);
    } else if (kind === 'frame') {
      if (!frameRefs.includes(str(e, 'ref') ?? '')) errors.push(`${id}: çerçeve tanımı yok`);
    } else {
      errors.push(`${id}: bilinmeyen tür ${String(kind)}`);
    }
  }
  return errors;
}
