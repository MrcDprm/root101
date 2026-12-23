import type { EntityState, SceneState } from '@root101/cekirdek';
import type { CableColor, CableSpec, LedState, PacketSpec, ScreenMode, SceneSpec } from '@root101/cizim';

// Ağ sahnelerinde adımların değiştirdiği varlıklar. Her varlığın kind özelliği türünü söyler.
// packet:   bir kablo üstündeki paket; t=0 kablonun başladığı cihazda, t=1 switch portunda
// led:      switch'in bir portunun LED'i; port 1'den başlar
// screen:   dizüstü bilgisayarın ekran durumu
// mac:      switch MAC tablosunun bir satırı
// terminal: bir cihazın terminal paneli; satırlar \n ile ayrılır
// frame:    Wireshark panelinde gösterilen çerçeve; ref, konunun frames listesindeki ad
// link:     bir kablonun durumu; tree en kısa yol ağacında, check bu turda kontrol edilen, idle diğerleri
// mark:     bir cihazın durumu; current işlenen, done tamamlanan, none işaretsiz
// label:    bir etiketin ikinci satırı, örneğin bir router'ın D değeri
// table:    tablo paneli; json, başlık ve satırları taşır
// vars:     adım metinlerindeki {yer}lerin değerleri
// model:    switch kasasının hub mı switch mi olduğu; hub ve switch karşılaştırmasında kutu değişir
// arp:      bir cihazın ARP önbelleğindeki bir kayıt
// unplug:   kablosu porttan çıkarılmış bir bağlantı; fiş masaya düşmüş çizilir
// clock:    masa deneyinin saati; tablo kayıtlarının yaşlanması için
export type EntityKind = 'packet' | 'led' | 'screen' | 'mac' | 'terminal' | 'frame' | 'link' | 'mark' | 'label' | 'table' | 'vars' | 'model' | 'arp' | 'unplug' | 'clock';

const str = (e: EntityState, k: string): string | undefined => (typeof e[k] === 'string' ? (e[k] as string) : undefined);
const num = (e: EntityState, k: string): number | undefined => (typeof e[k] === 'number' ? (e[k] as number) : undefined);
const ofKind = (frame: SceneState, kind: EntityKind) =>
  Object.entries(frame).filter(([, e]) => e.kind === kind) as [string, EntityState][];

const LED_STATES: readonly string[] = ['off', 'on', 'blink'];
const LINK_COLORS: Readonly<Record<string, CableColor>> = { tree: 'blue', check: 'yellow', idle: 'gray' };
const MARK_STATES: readonly string[] = ['current', 'done', 'none'];
const SCREEN_MODES: readonly string[] = ['idle', 'busy', 'done'];
const MODELS: readonly string[] = ['hub', 'switch'];

// Porttan çıkarılan kablonun fişi portun önünde masaya düşer.
const pulledRoute = (route: CableSpec['route']): CableSpec['route'] => {
  const end = route[route.length - 1];
  if (!end) return route;
  return [...route.slice(0, -1), [end[0] + 0.3, end[1] + 1.1, 0.12]];
};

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
  const hubs = new Set(ofKind(frame, 'model').filter(([, e]) => str(e, 'model') === 'hub').map(([, e]) => str(e, 'device')));
  const devices = base.devices.map((d) => {
    if (d.kind === 'switch') {
      const states: LedState[] = Array.from({ length: 8 }, () => 'off');
      for (const [, e] of leds) {
        const port = num(e, 'port');
        const state = str(e, 'state');
        if (str(e, 'device') === d.id && port && state && LED_STATES.includes(state)) states[port - 1] = state as LedState;
      }
      return { ...d, leds: states, ...(hubs.has(d.id) ? { model: 'hub' as const } : {}) };
    }
    const screen = screens.find(([, e]) => str(e, 'device') === d.id)?.[1];
    const mode = screen && str(screen, 'mode');
    return mode && SCREEN_MODES.includes(mode) ? { ...d, screen: mode as ScreenMode } : d;
  });
  const linkState = new Map(ofKind(frame, 'link').map(([, e]) => [str(e, 'cable'), str(e, 'state')]));
  const pulled = new Set(ofKind(frame, 'unplug').map(([, e]) => str(e, 'cable')));
  const cables = base.cables.map((c) => {
    const color = LINK_COLORS[linkState.get(c.id) ?? ''];
    const withColor = color ? { ...c, color } : c;
    return pulled.has(c.id) ? { ...withColor, route: pulledRoute(c.route) } : withColor;
  });
  const marks: Record<string, 'current' | 'done'> = {};
  for (const [, e] of ofKind(frame, 'mark')) {
    const device = str(e, 'device');
    const state = str(e, 'state');
    if (device && (state === 'current' || state === 'done')) marks[device] = state;
  }
  // Etiketin ikinci satırı ip ile, adı name ile değişir; örneğin bağlantı maliyeti sonradan değişebilir.
  const labelText = new Map(ofKind(frame, 'label').map(([, e]) => [str(e, 'tag'), { ip: str(e, 'ip'), name: str(e, 'name') }]));
  const tags = base.tags.map((t) => {
    const l = labelText.get(t.id);
    if (!l) return t;
    return { ...t, ...(l.ip ? { ip: l.ip } : {}), ...(l.name ? { name: l.name } : {}) };
  });
  return { ...base, devices, packets, cables, tags, ...(Object.keys(marks).length ? { marks } : {}) };
}

// Paket etiketleri konu dosyasında anahtar olarak yazılır, örneğin cevap; dil dosyasında karşılığı varsa o gösterilir.
export function translateLabels(spec: SceneSpec, labels: Readonly<Record<string, string>>): SceneSpec {
  return {
    ...spec,
    packets: spec.packets.map((p) => (p.label && labels[p.label] ? { ...p, label: labels[p.label] } : p)),
    // Cihaz etiketleri de çevrilir; karşılığı yazılmamış ad, örneğin A ya da Router, olduğu gibi kalır.
    tags: spec.tags.map((g) => (labels[g.name] ? { ...g, name: labels[g.name] as string } : g)),
  };
}

export interface TableView {
  readonly header: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

// Tablo paneli; satır sayısı adım adım artar.
export function tableOf(frame: SceneState): TableView | null {
  const found = ofKind(frame, 'table')[0];
  const json = found && str(found[1], 'json');
  if (!json) return null;
  const parsed = JSON.parse(json) as TableView;
  return Array.isArray(parsed.header) && Array.isArray(parsed.rows) ? parsed : null;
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
    } else if (kind === 'link') {
      if (!cables.has(str(e, 'cable') ?? '')) errors.push(`${id}: kablo yok`);
      if (!((str(e, 'state') ?? '') in LINK_COLORS)) errors.push(`${id}: bağlantı durumu geçersiz`);
    } else if (kind === 'mark') {
      if (!devices.has(str(e, 'device') ?? '')) errors.push(`${id}: cihaz yok`);
      if (!MARK_STATES.includes(str(e, 'state') ?? '')) errors.push(`${id}: işaret durumu geçersiz`);
    } else if (kind === 'label') {
      if (!base.tags.some((t) => t.id === str(e, 'tag'))) errors.push(`${id}: etiket yok`);
    } else if (kind === 'model') {
      if (base.devices.find((d) => d.id === str(e, 'device'))?.kind !== 'switch') errors.push(`${id}: switch yok`);
      if (!MODELS.includes(str(e, 'model') ?? '')) errors.push(`${id}: model hub ya da switch olmalı`);
    } else if (kind === 'arp') {
      if (!devices.has(str(e, 'device') ?? '')) errors.push(`${id}: cihaz yok`);
      if (!str(e, 'ip') || !str(e, 'mac')) errors.push(`${id}: ip ve mac gerekli`);
    } else if (kind === 'unplug') {
      if (!cables.has(str(e, 'cable') ?? '')) errors.push(`${id}: kablo yok`);
    } else if (kind === 'clock') {
      if (num(e, 'seconds') === undefined) errors.push(`${id}: saniye gerekli`);
    } else if (kind === 'table' || kind === 'vars') {
      // Tablo ve değerler sahneye çizilmez; panel ve metinler kullanır.
    } else {
      errors.push(`${id}: bilinmeyen tür ${String(kind)}`);
    }
  }
  return errors;
}
