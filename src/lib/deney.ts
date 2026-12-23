import type { EntityState, SceneState, Step, Value } from '@root101/cekirdek';
import { SIGNAL } from '@root101/cizim';
import { DATA, type FrameSpec } from './cerceve.ts';

// Masa deneyi. Kullanıcı sahnede bir cihaz seçip bir işlem yapınca, örneğin ping atınca ya da kablo
// çıkarınca, o adımın sahne durumundan devam eden adımları bu modül üretir. Ders adımları değişmez;
// deney, dersin hangi adımında başlarsa oradan dallanır.
//
// Ağın durumu sahne durumunun içinde taşınır, böylece hangi adımdan dallanılırsa dallanılsın ağ bilinir:
// model  kasanın hub mı switch mi olduğu
// mac    switch MAC tablosunun satırları, seen son görüldüğü saniye
// arp    bir cihazın ARP önbelleğindeki bir kayıt
// unplug çıkarılmış bir kablo
// clock  deneyin saati, saniye; kayıtların yaşlanması bununla hesaplanır

export interface LabHost {
  readonly id: string;
  readonly ip: string;
  readonly mac: string;
  readonly cable: string;
  readonly port: number;
  // Dizüstü bilgisayarlarda ekran vardır; ping sırasında ekran meşgul görünür.
  readonly screen?: boolean;
}

export interface LabConfig {
  // Switch ya da hub olarak çizilen kasanın cihaz kimliği.
  readonly box: string;
  readonly hosts: readonly LabHost[];
  // Ağda kimsenin kullanmadığı bir adres; buna ping atmak cevapsız ARP isteğini gösterir.
  readonly spareIp: string;
  readonly agingSeconds: number;
}

export type PingTarget = string;
export interface PingPair {
  readonly from: string;
  // Bir cihaz kimliği ya da SPARE, yani boştaki adres.
  readonly to: PingTarget;
}
export const SPARE = 'bos';

export type LabAction =
  | { readonly type: 'ping'; readonly pairs: readonly PingPair[] }
  | { readonly type: 'model'; readonly model: 'hub' | 'switch' }
  | { readonly type: 'clearTable' }
  | { readonly type: 'clearArp'; readonly host: string }
  | { readonly type: 'plug'; readonly host: string; readonly plugged: boolean }
  | { readonly type: 'wait'; readonly seconds: number };

// Adım metninin bir parçası. Değişkenlerde @a cihaz adına çevrilir, | ile ayrılmış değerler dile göre
// virgül ve ve ile birleştirilir; örneğin portlar 1|6|8 Türkçede 1, 6 ve 8 olur.
export interface TextPart {
  readonly key: string;
  readonly vars?: Readonly<Record<string, string | number>>;
}
export interface LabText {
  readonly title: TextPart;
  readonly body: readonly TextPart[];
}

export interface LabRun {
  readonly steps: readonly Step[];
  readonly texts: readonly LabText[];
  readonly frames: Readonly<Record<string, FrameSpec>>;
  readonly frameNames: Readonly<Record<string, TextPart>>;
}

export interface MacEntry {
  readonly mac: string;
  readonly port: number;
  readonly seen: number;
}

export interface Lab {
  readonly hub: boolean;
  readonly clock: number;
  readonly table: readonly MacEntry[];
  // Cihaz kimliğinden IP ve MAC eşleşmelerine.
  readonly arp: Readonly<Record<string, Readonly<Record<string, string>>>>;
  // Kablosu çıkarılmış cihazlar.
  readonly out: ReadonlySet<string>;
}

const BROADCAST = 'ff:ff:ff:ff:ff:ff';
const str = (e: EntityState, k: string) => (typeof e[k] === 'string' ? (e[k] as string) : undefined);
const num = (e: EntityState, k: string) => (typeof e[k] === 'number' ? (e[k] as number) : undefined);

// Sahne durumundan ağın durumu. Kablosu çıkarılmış porttaki tablo kayıtları geçersiz sayılır.
export function labFromScene(cfg: LabConfig, state: SceneState): Lab {
  const entities = Object.values(state);
  const hub = entities.some((e) => e.kind === 'model' && str(e, 'device') === cfg.box && str(e, 'model') === 'hub');
  const clock = entities.find((e) => e.kind === 'clock')?.seconds;
  const now = typeof clock === 'number' ? clock : 0;
  const out = new Set(
    entities.filter((e) => e.kind === 'unplug').flatMap((e) => cfg.hosts.filter((h) => h.cable === str(e, 'cable')).map((h) => h.id)),
  );
  const deadPorts = new Set(cfg.hosts.filter((h) => out.has(h.id)).map((h) => h.port));
  const table = hub
    ? []
    : entities
        .filter((e) => e.kind === 'mac' && (num(e, 'opacity') ?? 1) >= 0.5)
        .map((e) => ({ mac: str(e, 'mac') ?? '', port: num(e, 'port') ?? 0, seen: num(e, 'seen') ?? now }))
        .filter((e) => e.mac && !deadPorts.has(e.port));
  const arp: Record<string, Record<string, string>> = {};
  for (const h of cfg.hosts) arp[h.id] = {};
  for (const e of entities) {
    if (e.kind !== 'arp') continue;
    const device = str(e, 'device');
    const ip = str(e, 'ip');
    const mac = str(e, 'mac');
    if (device && ip && mac && arp[device]) arp[device][ip] = mac;
  }
  return { hub, clock: now, table, arp, out };
}

type FrameKind = 'arpReq' | 'arpRep' | 'echoReq' | 'echoRep';

interface Frame {
  readonly ref: string;
  readonly kind: FrameKind;
  readonly from: string;
  readonly srcMac: string;
  readonly dstMac: string;
  readonly srcIp: string;
  // ARP isteğinde sorulan adres, diğerlerinde hedef IP.
  readonly dstIp: string;
  readonly pair: number;
}

// Çıkış: bir çerçevenin kasadan bir cihaza giden kopyası.
interface Delivery {
  readonly frame: Frame;
  readonly host: LabHost;
  readonly packet: string;
}

const etherType = (kind: FrameKind) => (kind === 'arpReq' || kind === 'arpRep' ? 0x0806 : 0x0800);

function frameSpec(f: Frame, seq: number): FrameSpec {
  const eth = { layer: 'eth', values: { dst: f.dstMac, src: f.srcMac, type: etherType(f.kind) } };
  if (f.kind === 'arpReq' || f.kind === 'arpRep') {
    const request = f.kind === 'arpReq';
    return [
      eth,
      {
        layer: 'arp',
        values: {
          htype: 1,
          ptype: 0x0800,
          hlen: 6,
          plen: 4,
          opcode: request ? 1 : 2,
          sha: f.srcMac,
          spa: f.srcIp,
          tha: request ? '00:00:00:00:00:00' : f.dstMac,
          tpa: f.dstIp,
        },
      },
    ];
  }
  const request = f.kind === 'echoReq';
  return [
    eth,
    { layer: 'ipv4', values: { verihl: 0x45, tos: 0, id: 0x6000 + seq, flagsfrag: 0x4000, ttl: 64, proto: 1, src: f.srcIp, dst: f.dstIp } },
    { layer: 'icmp', values: { type: request ? 8 : 0, code: 0, rest: 0x51a00001 } },
    { layer: DATA, values: { length: 56 } },
  ];
}

const isRequest = (k: FrameKind) => k === 'arpReq' || k === 'echoReq';
const LABELS: Record<FrameKind, string> = { arpReq: 'ARP ?', arpRep: 'ARP', echoReq: 'ping', echoRep: 'cevap' };

// Sahnedeki paket, dersin ve deneyin aynı biçimde çizdiği varlık.
const packetEntity = (cable: string, t: number, kind: FrameKind, opacity: number, ref?: string, label?: string): Record<string, Value> => ({
  kind: 'packet',
  cable,
  t,
  color: isRequest(kind) ? SIGNAL.request : SIGNAL.reply,
  opacity,
  ...(ref ? { frame: ref } : {}),
  ...(label ? { label } : {}),
});

const list = (items: readonly (string | number)[]) => items.join('|');
const dev = (id: string) => `@${id}`;
export const macId = (mac: string) => `mac-${mac.replaceAll(':', '')}`;
export const arpId = (host: string, ip: string) => `arp-${host}-${ip.replaceAll('.', '-')}`;

// Switch terminalinde Cisco biçiminde tablo; yalnızca derste switch terminali açıksa güncellenir.
const ciscoMac = (mac: string) => (mac.replaceAll(':', '').match(/.{4}/g) ?? []).join('.');
export function ciscoTable(rows: readonly { mac: string; port: number }[]): string {
  const head = ['switch# show mac address-table dynamic', '          Mac Address Table', '-------------------------------------------', 'Vlan    Mac Address       Type        Ports', '----    -----------       --------    -----'];
  const body = rows.map((r) => `   1    ${ciscoMac(r.mac)}    DYNAMIC     Gi0/${r.port}`);
  return [...head, ...body, `Total Mac Addresses for this criterion: ${rows.length}`].join('\n');
}

// Bir işlemin adımlarını üretir. base dallanılan adımın sahne durumu, prefix bu deneyin adım ve çerçeve
// kimliklerine eklenen ön ektir; aynı zaman çizelgesindeki işlemler farklı ön ek alır.
export function runLab(cfg: LabConfig, base: SceneState, action: LabAction, prefix: string): LabRun {
  const host = (id: string) => cfg.hosts.find((h) => h.id === id);
  const lab = labFromScene(cfg, base);
  let clock = lab.clock;
  let table: MacEntry[] = [...lab.table];
  const arp: Record<string, Record<string, string>> = Object.fromEntries(Object.entries(lab.arp).map(([k, v]) => [k, { ...v }]));
  const out = new Set(lab.out);
  let hub = lab.hub;

  const steps: { id: string; duration: number; patch: Record<string, Record<string, Value> | null> }[] = [];
  const texts: LabText[] = [];
  const frames: Record<string, FrameSpec> = {};
  const frameNames: Record<string, TextPart> = {};

  // Sahnede şu an bulunan varlıklar; yenileri eklendikçe ve silindikçe güncellenir.
  const live = new Set(Object.keys(base));
  const push = (duration: number, patch: Record<string, Record<string, Value> | null>, text: LabText) => {
    for (const [id, v] of Object.entries(patch)) {
      if (v === null) live.delete(id);
      else live.add(id);
    }
    steps.push({ id: `${prefix}-${steps.length + 1}`, duration, patch });
    texts.push(text);
  };
  // Bir sonraki adımda hareket edecek varlık, önceki adımın sonunda görünmez olarak yerine konur.
  const spawn = (id: string, entity: Record<string, Value>) => {
    const last = steps[steps.length - 1];
    if (!last) throw new Error('Önce bir adım olmalı');
    last.patch[id] = entity;
    live.add(id);
  };

  const ledPatch = (blink: ReadonlySet<number> = new Set()) => {
    const patch: Record<string, Record<string, Value>> = {};
    for (const h of cfg.hosts) {
      patch[`led-${h.port}`] = { kind: 'led', device: cfg.box, port: h.port, state: out.has(h.id) ? 'off' : blink.has(h.port) ? 'blink' : 'on' };
    }
    return patch;
  };

  // Tablonun ve ARP önbelleklerinin sahnedeki karşılığı; değişen satırlar eklenir, silinenler kaldırılır.
  const statePatch = () => {
    const patch: Record<string, Record<string, Value> | null> = {};
    const macs = new Set(table.map((e) => macId(e.mac)));
    for (const id of live) {
      const e = base[id];
      const isMac = id.startsWith('mac-') || e?.kind === 'mac';
      if (isMac && !macs.has(id)) patch[id] = null;
    }
    for (const e of table) {
      const owner = cfg.hosts.find((h) => h.mac === e.mac);
      patch[macId(e.mac)] = { kind: 'mac', port: e.port, mac: e.mac, device: owner?.id ?? '', seen: e.seen };
    }
    const arps = new Set<string>();
    for (const [h, entries] of Object.entries(arp)) {
      for (const [ip, mac] of Object.entries(entries)) {
        arps.add(arpId(h, ip));
        patch[arpId(h, ip)] = { kind: 'arp', device: h, ip, mac };
      }
    }
    for (const id of live) {
      const e = base[id];
      if ((id.startsWith('arp-') || e?.kind === 'arp') && !arps.has(id)) patch[id] = null;
    }
    patch.saat = { kind: 'clock', seconds: clock };
    if (live.has('terminal-switch') && !hub) patch['terminal-switch'] = { text: ciscoTable([...table].sort((a, b) => a.port - b.port)), highlight: 0 };
    return patch;
  };

  // Önceki işlemden kalan paketler kaldırılır; deney temiz bir sahneyle başlar.
  const clearPackets = () => {
    const patch: Record<string, null> = {};
    for (const id of live) if (base[id]?.kind === 'packet' || id.startsWith(`${prefix}p`)) patch[id] = null;
    return patch;
  };

  if (action.type === 'model') {
    hub = action.model === 'hub';
    table = [];
    push(
      900,
      { ...clearPackets(), ...ledPatch(), kasa: { kind: 'model', device: cfg.box, model: action.model }, ...statePatch() },
      { title: { key: hub ? 'model-hub-baslik' : 'model-switch-baslik' }, body: [{ key: hub ? 'model-hub' : 'model-switch' }] },
    );
  } else if (action.type === 'clearTable') {
    table = [];
    push(900, { ...clearPackets(), ...ledPatch(), ...statePatch() }, { title: { key: 'tablo-temiz-baslik' }, body: [{ key: 'tablo-temiz' }] });
  } else if (action.type === 'clearArp') {
    arp[action.host] = {};
    push(900, { ...clearPackets(), ...ledPatch(), ...statePatch() }, { title: { key: 'arp-temiz-baslik' }, body: [{ key: 'arp-temiz', vars: { cihaz: dev(action.host) } }] });
  } else if (action.type === 'plug') {
    const h = host(action.host);
    if (!h) throw new RangeError(`Cihaz yok: ${action.host}`);
    if (action.plugged) out.delete(h.id);
    else {
      out.add(h.id);
      table = table.filter((e) => e.port !== h.port);
    }
    const patch: Record<string, Record<string, Value> | null> = { ...clearPackets(), ...ledPatch(), ...statePatch() };
    patch[`kablo-durum-${h.id}`] = action.plugged ? null : { kind: 'unplug', cable: h.cable };
    const body: TextPart[] = [{ key: action.plugged ? 'kablo-tak' : 'kablo-cikar', vars: { cihaz: dev(h.id), port: h.port } }];
    if (!hub) body.push({ key: action.plugged ? 'kablo-tak-switch' : 'kablo-cikar-switch' });
    push(900, patch, { title: { key: action.plugged ? 'kablo-tak-baslik' : 'kablo-cikar-baslik' }, body });
  } else if (action.type === 'wait') {
    clock += action.seconds;
    const before = table.length;
    table = table.filter((e) => clock - e.seen <= cfg.agingSeconds);
    const removed = before - table.length;
    push(
      900,
      { ...clearPackets(), ...ledPatch(), ...statePatch() },
      {
        title: { key: 'bekle-baslik', vars: { saniye: action.seconds } },
        body: [{ key: hub ? 'bekle-hub' : removed > 0 ? 'bekle' : 'bekle-yok', vars: { saniye: action.seconds, n: removed } }],
      },
    );
  } else {
    runPing(action.pairs);
  }

  return { steps, texts, frames, frameNames };

  function runPing(pairs: readonly PingPair[]) {
    clock += 2;
    let seq = 0;
    let packetNo = 0;
    const newPacket = () => `${prefix}p${++packetNo}`;
    const targetIp = (p: PingPair) => (p.to === SPARE ? cfg.spareIp : (host(p.to)?.ip ?? cfg.spareIp));
    const status = pairs.map((): 'running' | 'ok' | 'arp' | 'timeout' | 'cable' => 'running');
    // ARP cevabı bekleyen IP paketleri: cihaz, beklenen IP ve gönderilecek çerçeve türü.
    const waiting: { host: string; ip: string; kind: 'echoReq' | 'echoRep'; pair: number }[] = [];
    const asked = new Set<string>();

    const makeFrame = (kind: FrameKind, from: LabHost, dstMac: string, dstIp: string, pair: number): Frame => {
      const toKey = kind === 'arpReq' ? dstIp.split('.').pop() : (cfg.hosts.find((h) => h.mac === dstMac)?.id ?? 'x');
      const ref = `${prefix}-${kind}-${from.id}-${toKey}`;
      const f: Frame = { ref, kind, from: from.id, srcMac: from.mac, dstMac, srcIp: from.ip, dstIp, pair };
      if (!frames[ref]) {
        frames[ref] = frameSpec(f, ++seq);
        const target = kind === 'arpReq' ? dstIp : dev(cfg.hosts.find((h) => h.mac === dstMac)?.id ?? '');
        frameNames[ref] = { key: `cerceve-${kind}`, vars: { kaynak: dev(from.id), hedef: target } };
      }
      return f;
    };

    // Bir cihazın bir IP adresine paket göndermesi: MAC biliniyorsa çerçeve hemen çıkar, bilinmiyorsa önce ARP sorulur.
    const sendIp = (from: LabHost, ip: string, kind: 'echoReq' | 'echoRep', pair: number, outbox: Frame[]) => {
      const mac = arp[from.id]?.[ip];
      if (mac) {
        outbox.push(makeFrame(kind, from, mac, ip, pair));
        return 'direct' as const;
      }
      waiting.push({ host: from.id, ip, kind, pair });
      const key = `${from.id}>${ip}`;
      if (!asked.has(key)) {
        asked.add(key);
        outbox.push(makeFrame('arpReq', from, BROADCAST, ip, pair));
      }
      return 'arp' as const;
    };

    // Giriş adımı: komut terminale yazılır, gönderenin ekranı meşgul olur, ilk çerçeveler yerine konur.
    const introPatch: Record<string, Record<string, Value> | null> = { ...clearPackets(), ...ledPatch(), ...statePatch() };
    const introBody: TextPart[] = [];
    let pending: Frame[] = [];
    pairs.forEach((p, i) => {
      const from = host(p.from);
      if (!from) throw new RangeError(`Cihaz yok: ${p.from}`);
      const ip = targetIp(p);
      const term = `terminal-${from.id}`;
      introPatch[term] = {
        kind: 'terminal',
        title: str(base[term] ?? {}, 'title') ?? from.id,
        text: `$ ping -c 1 ${ip}\nPING ${ip} (${ip}) 56(84) bytes of data.`,
        highlight: 0,
      };
      if (from.screen) introPatch[`ekran-${from.id}`] = { kind: 'screen', device: from.id, mode: 'busy' };
      const hedef = p.to === SPARE ? ip : dev(p.to);
      if (out.has(from.id)) {
        status[i] = 'cable';
        introBody.push({ key: 'ping-kablo-yok', vars: { kaynak: dev(from.id), hedef } });
        return;
      }
      const how = sendIp(from, ip, 'echoReq', i, pending);
      introBody.push({ key: how === 'direct' ? 'ping-bilinen' : 'ping-bilinmeyen', vars: { kaynak: dev(from.id), hedef, ip } });
    });
    push(700, introPatch, {
      title: pairs.length > 1 ? { key: 'ping-coklu-baslik' } : { key: 'ping-baslik', vars: { kaynak: dev(pairs[0]?.from ?? ''), hedef: pairs[0]?.to === SPARE ? cfg.spareIp : dev(pairs[0]?.to ?? '') } },
      body: introBody,
    });

    // Bir önceki dalganın teslimleri: kabul edilen paket kaybolur, atılan kırmızıya döner. Metni bir sonraki adıma eklenir.
    let lastDeliveries: { packet: string; accepted: boolean }[] = [];
    let lastNoise: string[] = [];
    let deliveryText: TextPart[] = [];
    let serialize = false;
    const collided = new Set<string>();
    let guard = 0;

    const settlePatch = () => {
      const patch: Record<string, Record<string, Value> | null> = {};
      for (const d of lastDeliveries) patch[d.packet] = d.accepted ? null : { color: SIGNAL.dropped, scale: 0, opacity: 0 };
      for (const id of lastNoise) patch[id] = { scale: 0, opacity: 0 };
      return patch;
    };
    const cleanupPatch = (ids: readonly string[]) => Object.fromEntries(ids.map((id) => [id, null]));

    while (pending.length > 0 && guard++ < 40) {
      const wave = serialize ? pending.splice(0, 1) : pending.splice(0);
      // Gönderim adımı: çerçeveler kasaya doğru ilerler.
      const sendIds: string[] = [];
      const goBody: TextPart[] = [...deliveryText];
      const settled = [...lastDeliveries.filter((d) => !d.accepted).map((d) => d.packet), ...lastNoise];
      for (const f of wave) {
        const from = host(f.from);
        if (!from) continue;
        const id = newPacket();
        sendIds.push(id);
        spawn(id, packetEntity(from.cable, 0, f.kind, 0, f.ref, LABELS[f.kind]));
        const retry = collided.has(f.ref);
        goBody.push({ key: retry ? 'yeniden' : `gonder-${f.kind}`, vars: { kaynak: dev(f.from), hedef: f.kind === 'arpReq' ? f.dstIp : dev(cfg.hosts.find((h) => h.mac === f.dstMac)?.id ?? ''), ip: f.dstIp } });
      }
      const goPatch: Record<string, Record<string, Value> | null> = { ...settlePatch(), ...ledPatch(new Set(wave.map((f) => host(f.from)?.port ?? 0))) };
      sendIds.forEach((id) => (goPatch[id] = { t: 0.8, opacity: 1 }));
      goPatch.cerceve = { kind: 'frame', ref: wave[0]?.ref ?? '' };
      const first = wave[0];
      push(1400, goPatch, {
        title: wave.length > 1 ? { key: 'gonder-coklu-baslik' } : { key: first && collided.has(first.ref) ? 'yeniden-baslik' : `gonder-${first?.kind ?? 'echoReq'}-baslik` },
        body: goBody,
      });
      lastDeliveries = [];
      lastNoise = [];
      deliveryText = [];

      // Kasa adımı.
      const kPatch: Record<string, Record<string, Value> | null> = { ...cleanupPatch(settled), ...cleanupPatch(sendIds) };
      const kBody: TextPart[] = [];
      const plugged = cfg.hosts.filter((h) => !out.has(h.id));
      if (hub && wave.length > 1) {
        // Hub'da iki sinyal aynı anda gelirse bütün kablolarda üst üste biner; gönderenler sırayla yeniden dener.
        plugged.forEach((h, i) => {
          const id = newPacket();
          spawn(id, { kind: 'packet', cable: h.cable, t: 1, color: SIGNAL.dropped, opacity: 0, ...(i === 0 ? { label: 'cakisma' } : {}) });
          kPatch[id] = { t: 0.45, opacity: 1 };
          lastNoise.push(id);
        });
        Object.assign(kPatch, ledPatch(new Set(plugged.map((h) => h.port))));
        for (const f of wave) collided.add(f.ref);
        pending = [...wave, ...pending];
        serialize = true;
        push(1600, kPatch, { title: { key: 'cakisma-baslik' }, body: [{ key: 'cakisma', vars: { kaynak: list(wave.map((f) => dev(f.from))) } }] });
        continue;
      }

      const deliveries: Delivery[] = [];
      const outPorts = new Set<number>();
      const perCable = new Map<string, number>();
      for (const f of wave) {
        const from = host(f.from);
        if (!from) continue;
        let targets: LabHost[];
        if (hub) {
          targets = plugged.filter((h) => h.id !== from.id);
          kBody.push({ key: 'hub-tekrar', vars: { portlar: list(targets.map((h) => h.port)) } });
        } else {
          const known = table.find((e) => e.mac === f.srcMac);
          if (!known) {
            table.push({ mac: f.srcMac, port: from.port, seen: clock });
            kBody.push({ key: 'switch-ogren', vars: { kaynak: dev(from.id), port: from.port } });
          } else if (known.port !== from.port) {
            table = table.map((e) => (e.mac === f.srcMac ? { ...e, port: from.port, seen: clock } : e));
            kBody.push({ key: 'switch-tasindi', vars: { kaynak: dev(from.id), port: from.port } });
          } else {
            table = table.map((e) => (e.mac === f.srcMac ? { ...e, seen: clock } : e));
          }
          const dest = f.dstMac === BROADCAST ? undefined : table.find((e) => e.mac === f.dstMac);
          if (f.dstMac === BROADCAST || !dest) {
            targets = plugged.filter((h) => h.id !== from.id);
            const key = f.dstMac === BROADCAST ? 'switch-yayin' : 'switch-bilinmeyen';
            kBody.push({ key: targets.length ? key : 'switch-port-yok', vars: { portlar: list(targets.map((h) => h.port)) } });
          } else if (dest.port === from.port) {
            targets = [];
            kBody.push({ key: 'switch-filtre', vars: { port: dest.port } });
          } else {
            targets = plugged.filter((h) => h.port === dest.port);
            kBody.push({ key: 'switch-ilet', vars: { port: dest.port } });
          }
        }
        for (const h of targets) {
          const id = newPacket();
          const n = perCable.get(h.cable) ?? 0;
          perCable.set(h.cable, n + 1);
          // Aynı kabloda birden fazla kopya varsa aralıklı dizilir; etiketi yalnızca ilki taşır, yazılar üst üste binmez.
          spawn(id, packetEntity(h.cable, 1, f.kind, 0, f.ref, n === 0 ? LABELS[f.kind] : undefined));
          kPatch[id] = { t: 0.25 + 0.25 * n, opacity: 1 };
          outPorts.add(h.port);
          deliveries.push({ frame: f, host: h, packet: id });
        }
      }
      Object.assign(kPatch, ledPatch(outPorts), statePatch());
      const kTitle = hub ? 'hub-tekrar-baslik' : kBody.some((b) => b.key === 'switch-yayin' || b.key === 'switch-bilinmeyen') ? 'switch-kopya-baslik' : 'switch-ilet-baslik';
      push(1600, kPatch, { title: { key: kTitle }, body: kBody });

      // Teslim: her cihaz kendisine gelen kopyaya bakar. Yeni çerçeveler bir sonraki dalgada gönderilir.
      const outbox: Frame[] = [];
      const dropped = new Map<string, string[]>();
      for (const d of deliveries) {
        const f = d.frame;
        const h = d.host;
        const mine = f.dstMac === h.mac;
        if (f.kind === 'arpReq') {
          if (f.dstIp !== h.ip) {
            (dropped.get('drop-arp') ?? dropped.set('drop-arp', []).get('drop-arp'))?.push(dev(h.id));
            lastDeliveries.push({ packet: d.packet, accepted: false });
            continue;
          }
          (arp[h.id] ??= {})[f.srcIp] = f.srcMac;
          lastDeliveries.push({ packet: d.packet, accepted: true });
          deliveryText.push({ key: 'al-arpReq', vars: { cihaz: dev(h.id), kaynak: dev(f.from) } });
          outbox.push(makeFrame('arpRep', h, f.srcMac, f.srcIp, f.pair));
          continue;
        }
        if (!mine) {
          (dropped.get('drop-mac') ?? dropped.set('drop-mac', []).get('drop-mac'))?.push(dev(h.id));
          lastDeliveries.push({ packet: d.packet, accepted: false });
          continue;
        }
        lastDeliveries.push({ packet: d.packet, accepted: true });
        if (f.kind === 'arpRep') {
          (arp[h.id] ??= {})[f.srcIp] = f.srcMac;
          deliveryText.push({ key: 'al-arpRep', vars: { cihaz: dev(h.id), kaynak: dev(f.from) } });
          for (const w of waiting.filter((x) => x.host === h.id && x.ip === f.srcIp)) outbox.push(makeFrame(w.kind, h, f.srcMac, w.ip, w.pair));
          for (let i = waiting.length - 1; i >= 0; i--) if (waiting[i]?.host === h.id && waiting[i]?.ip === f.srcIp) waiting.splice(i, 1);
        } else if (f.kind === 'echoReq') {
          const how = sendIp(h, f.srcIp, 'echoRep', f.pair, outbox);
          deliveryText.push({ key: how === 'direct' ? 'al-echoReq' : 'al-echoReq-arp', vars: { cihaz: dev(h.id), kaynak: dev(f.from) } });
        } else {
          status[f.pair] = 'ok';
          deliveryText.push({ key: 'al-echoRep', vars: { cihaz: dev(h.id), kaynak: dev(f.from) } });
        }
      }
      for (const [key, names] of dropped) deliveryText.unshift({ key: names.length > 1 ? `${key}-cok` : key, vars: { cihazlar: list(names) } });
      for (const f of outbox) if (!pending.some((p) => p.ref === f.ref)) pending.push(f);
      clock += 1;
    }

    // Sonuç adımı: cevap gelmeyen ping'ler zaman aşımına uğrar; terminale sonuç yazılır.
    const endPatch: Record<string, Record<string, Value> | null> = { ...settlePatch(), ...ledPatch(), ...statePatch(), cerceve: null };
    const endBody: TextPart[] = [...deliveryText];
    pairs.forEach((p, i) => {
      const from = host(p.from);
      if (!from) return;
      const ip = targetIp(p);
      if (status[i] === 'running') status[i] = waiting.some((w) => w.host === from.id && w.pair === i && w.kind === 'echoReq') ? 'arp' : 'timeout';
      const term = `terminal-${from.id}`;
      const head = `$ ping -c 1 ${ip}\nPING ${ip} (${ip}) 56(84) bytes of data.`;
      const result = {
        ok: `64 bytes from ${ip}: icmp_seq=1 ttl=64 time=0.41 ms`,
        arp: `From ${from.ip} icmp_seq=1 Destination Host Unreachable`,
        timeout: '1 packets transmitted, 0 received, 100% packet loss',
        cable: 'ping: connect: Network is unreachable',
        running: '',
      }[status[i] ?? 'timeout'];
      endPatch[term] = { text: status[i] === 'cable' ? `$ ping -c 1 ${ip}\n${result}` : `${head}\n${result}`, highlight: status[i] === 'cable' ? 1 : 2 };
      if (from.screen) endPatch[`ekran-${from.id}`] = { mode: status[i] === 'ok' ? 'done' : 'idle' };
      endBody.push({ key: `sonuc-${status[i] ?? 'timeout'}`, vars: { kaynak: dev(from.id), hedef: p.to === SPARE ? ip : dev(p.to), ip } });
    });
    const allOk = status.every((s) => s === 'ok');
    const noneOk = status.every((s) => s !== 'ok');
    push(900, endPatch, { title: { key: allOk ? 'sonuc-ok-baslik' : noneOk ? 'sonuc-yok-baslik' : 'sonuc-karisik-baslik' }, body: endBody });
    // Son adımda atılan paketler görünmez kalır; bir sonraki işlem sahneyi temizler.
  }
}

// Adım metnini dile göre yazar. names cihaz kimliğinden cihaz adına, and dildeki ve bağlacıdır.
export function renderPart(part: TextPart, templates: Readonly<Record<string, string>>, names: Readonly<Record<string, string>>, and: string): string {
  const template = templates[part.key];
  if (template === undefined) throw new Error(`Deney metni yok: ${part.key}`);
  // Adın ardından değer de gelebilir: @kod 300 yazısında yalnız kod çevrilir.
  const one = (v: string) => v.replace(/^@(\S+)/, (_, id: string) => names[id] ?? id);
  const values: Record<string, string> = {};
  for (const [k, raw] of Object.entries(part.vars ?? {})) {
    const items = String(raw).split('|').filter((x) => x !== '').map(one);
    values[k] = items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1]}`;
  }
  return template.replace(/\{(\w+)\}/g, (m, k: string) => values[k] ?? m);
}

// Deney metinlerindeki ondalık sayılar noktayla gelir, 62.5 gibi; Türkçede ayırıcı virgüldür. İki tür diziye dokunulmaz:
// 192.168.1.1 gibi birden çok noktalı diziler, yani IP adresleri, ve TLS 1.2 ya da HTTP/1.1 gibi büyük harfli bir
// kısaltmanın hemen ardından gelen sürüm numaraları.
export const localNumbers = (text: string, lang: 'tr' | 'en') =>
  lang === 'tr' ? text.replace(/(?<![\d.])(?<![A-Z]{2}[ /])(\d+)\.(\d+)(?!\.?\d)/g, '$1,$2') : text;

export const renderText = (text: LabText, templates: Readonly<Record<string, string>>, names: Readonly<Record<string, string>>, and: string) => ({
  baslik: renderPart(text.title, templates, names, and),
  metin: text.body.map((b) => renderPart(b, templates, names, and)).join(' '),
});

// Deneyin yapılabilir işlemleri; panel yalnızca bunları gösterir.
export function labOptions(cfg: LabConfig, state: SceneState) {
  const lab = labFromScene(cfg, state);
  return {
    hub: lab.hub,
    tableSize: lab.table.length,
    arpSize: (id: string) => Object.keys(lab.arp[id] ?? {}).length,
    plugged: (id: string) => !lab.out.has(id),
    targets: (id: string) => [...cfg.hosts.filter((h) => h.id !== id).map((h) => h.id), SPARE],
  };
}

export const arpRows = (state: SceneState) =>
  Object.values(state)
    .filter((e) => e.kind === 'arp' && (num(e, 'opacity') ?? 1) >= 0.5)
    .map((e) => ({ device: str(e, 'device') ?? '', ip: str(e, 'ip') ?? '', mac: str(e, 'mac') ?? '' }))
    .sort((a, b) => a.device.localeCompare(b.device) || a.ip.localeCompare(b.ip));
