// Protokol başlıklarının alan tanımları ve bir çerçevenin baytlara çevrilmesi.
// Wireshark paneli ve başlık yapısı çizimi aynı tanımdan beslenir.

export type FieldFormat = 'mac' | 'ipv4' | 'uint' | 'hex';
export type FieldValue = string | number;

export interface FieldDef {
  readonly key: string;
  // Wireshark'taki alan adı; panel gerçek görünümü verir, bu yüzden İngilizce kalır.
  readonly name: string;
  readonly bytes: number;
  readonly format: FieldFormat;
  // Bilinen değerlerin adları, örneğin Opcode 1 = request.
  readonly names?: Readonly<Record<number, string>>;
  readonly tr: string;
  readonly en: string;
}

export interface LayerDef {
  readonly key: string;
  readonly title: (values: Readonly<Record<string, FieldValue>>) => string;
  readonly fields: readonly FieldDef[];
}

export interface LayerSpec {
  readonly layer: string;
  readonly values: Readonly<Record<string, FieldValue>>;
}

export type FrameSpec = readonly LayerSpec[];

const ETHERNET: LayerDef = {
  key: 'eth',
  title: (v) => `Ethernet II, Src: ${v.src}, Dst: ${v.dst}`,
  fields: [
    {
      key: 'dst',
      name: 'Destination',
      bytes: 6,
      format: 'mac',
      tr: 'Çerçevenin gideceği cihazın MAC adresi. ff:ff:ff:ff:ff:ff yayın adresidir, ağdaki herkes alır.',
      en: 'MAC address of the device the frame goes to. ff:ff:ff:ff:ff:ff is the broadcast address, everyone on the network receives it.',
    },
    {
      key: 'src',
      name: 'Source',
      bytes: 6,
      format: 'mac',
      tr: 'Çerçeveyi gönderen cihazın MAC adresi. Switch tablosunu bu alana bakarak öğrenir.',
      en: 'MAC address of the device that sent the frame. The switch learns its table from this field.',
    },
    {
      key: 'type',
      name: 'Type',
      bytes: 2,
      format: 'hex',
      names: { 0x0806: 'ARP', 0x0800: 'IPv4', 0x86dd: 'IPv6' },
      tr: 'Çerçevenin içinde hangi protokolün taşındığı. 0x0806 ARP demektir.',
      en: 'Which protocol the frame carries. 0x0806 means ARP.',
    },
  ],
};

const ARP: LayerDef = {
  key: 'arp',
  title: (v) => `Address Resolution Protocol (${v.opcode === 2 ? 'reply' : 'request'})`,
  fields: [
    {
      key: 'htype',
      name: 'Hardware type',
      bytes: 2,
      format: 'uint',
      names: { 1: 'Ethernet' },
      tr: 'Fiziksel ağın türü. 1, Ethernet demektir.',
      en: 'Type of the physical network. 1 means Ethernet.',
    },
    {
      key: 'ptype',
      name: 'Protocol type',
      bytes: 2,
      format: 'hex',
      names: { 0x0800: 'IPv4' },
      tr: 'Çözülmek istenen adresin protokolü. 0x0800 IPv4 demektir.',
      en: 'Protocol of the address being resolved. 0x0800 means IPv4.',
    },
    {
      key: 'hlen',
      name: 'Hardware size',
      bytes: 1,
      format: 'uint',
      tr: 'Donanım adresinin bayt uzunluğu. MAC adresi 6 bayttır.',
      en: 'Length of the hardware address in bytes. A MAC address is 6 bytes.',
    },
    {
      key: 'plen',
      name: 'Protocol size',
      bytes: 1,
      format: 'uint',
      tr: 'Protokol adresinin bayt uzunluğu. IPv4 adresi 4 bayttır.',
      en: 'Length of the protocol address in bytes. An IPv4 address is 4 bytes.',
    },
    {
      key: 'opcode',
      name: 'Opcode',
      bytes: 2,
      format: 'uint',
      names: { 1: 'request', 2: 'reply' },
      tr: 'İşlem: 1 istek, 2 cevap.',
      en: 'Operation: 1 is a request, 2 is a reply.',
    },
    {
      key: 'sha',
      name: 'Sender MAC address',
      bytes: 6,
      format: 'mac',
      tr: 'Gönderenin MAC adresi. Cevabı alan cihaz bu eşleşmeyi kendi önbelleğine de yazar.',
      en: 'MAC address of the sender. The receiver also stores this mapping in its own cache.',
    },
    {
      key: 'spa',
      name: 'Sender IP address',
      bytes: 4,
      format: 'ipv4',
      tr: 'Gönderenin IP adresi.',
      en: 'IP address of the sender.',
    },
    {
      key: 'tha',
      name: 'Target MAC address',
      bytes: 6,
      format: 'mac',
      tr: 'Hedefin MAC adresi. İstekte bilinmediği için sıfırlarla doldurulur.',
      en: 'MAC address of the target. In a request it is unknown, so it is filled with zeros.',
    },
    {
      key: 'tpa',
      name: 'Target IP address',
      bytes: 4,
      format: 'ipv4',
      tr: 'MAC adresi sorulan cihazın IP adresi.',
      en: 'IP address of the device whose MAC address is being asked for.',
    },
  ],
};

export const LAYERS: Readonly<Record<string, LayerDef>> = { eth: ETHERNET, arp: ARP };

export class FrameError extends Error {
  override name = 'FrameError';
}

function macBytes(v: FieldValue, where: string): number[] {
  const parts = String(v).split(':');
  if (parts.length !== 6 || parts.some((p) => !/^[0-9a-f]{2}$/i.test(p))) throw new FrameError(`${where}: geçersiz MAC adresi ${v}`);
  return parts.map((p) => Number.parseInt(p, 16));
}

function ipv4Bytes(v: FieldValue, where: string): number[] {
  const parts = String(v).split('.');
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : Number.NaN));
  if (parts.length !== 4 || nums.some((n) => !(n >= 0 && n <= 255))) throw new FrameError(`${where}: geçersiz IPv4 adresi ${v}`);
  return nums;
}

function uintBytes(v: FieldValue, size: number, where: string): number[] {
  const n = typeof v === 'number' ? v : Number.NaN;
  if (!Number.isInteger(n) || n < 0 || n >= 2 ** (8 * size)) throw new FrameError(`${where}: ${size} bayta sığmayan değer ${v}`);
  return Array.from({ length: size }, (_, i) => Math.floor(n / 2 ** (8 * (size - 1 - i))) % 256);
}

export interface FieldSpan {
  readonly layer: number;
  readonly field: string;
  readonly start: number;
  readonly end: number;
}

export interface EncodedFrame {
  readonly bytes: readonly number[];
  readonly spans: readonly FieldSpan[];
}

export function encodeFrame(frame: FrameSpec): EncodedFrame {
  const bytes: number[] = [];
  const spans: FieldSpan[] = [];
  frame.forEach((spec, layer) => {
    const def = LAYERS[spec.layer];
    if (!def) throw new FrameError(`Bilinmeyen katman: ${spec.layer}`);
    for (const f of def.fields) {
      const v = spec.values[f.key];
      const where = `${spec.layer}.${f.key}`;
      if (v === undefined) throw new FrameError(`${where}: değer eksik`);
      const part = f.format === 'mac' ? macBytes(v, where) : f.format === 'ipv4' ? ipv4Bytes(v, where) : uintBytes(v, f.bytes, where);
      if (part.length !== f.bytes) throw new FrameError(`${where}: ${f.bytes} bayt olmalı`);
      spans.push({ layer, field: f.key, start: bytes.length, end: bytes.length + part.length });
      bytes.push(...part);
    }
  });
  return { bytes, spans };
}

// Alanın Wireshark'taki satırı: Type: ARP (0x0806), Opcode: request (1) gibi.
export function fieldLine(f: FieldDef, v: FieldValue): string {
  const name = typeof v === 'number' ? f.names?.[v] : undefined;
  if (f.format === 'hex' && typeof v === 'number') {
    const hex = `0x${v.toString(16).padStart(f.bytes * 2, '0')}`;
    return `${f.name}: ${name ? `${name} (${hex})` : hex}`;
  }
  if (f.format === 'mac' && String(v).toLowerCase() === 'ff:ff:ff:ff:ff:ff') return `${f.name}: Broadcast (${v})`;
  return `${f.name}: ${name ? `${name} (${v})` : v}`;
}

// Bayt dökümü satırları: 0000  ff ff ff ... Wireshark satır başına 16 bayt gösterir; dar ekranda 8 bayt sığar.
export function hexRows(bytes: readonly number[], perRow = 16): { offset: string; cells: { index: number; hex: string }[] }[] {
  const rows = [];
  for (let i = 0; i < bytes.length; i += perRow) {
    rows.push({
      offset: i.toString(16).padStart(4, '0'),
      cells: bytes.slice(i, i + perRow).map((b, j) => ({ index: i + j, hex: b.toString(16).padStart(2, '0') })),
    });
  }
  return rows;
}

// Tarayıcıya gönderilen, fonksiyon içermeyen panel görünümü.
export interface FrameView {
  readonly bytes: readonly number[];
  readonly layers: readonly {
    readonly title: string;
    readonly fields: readonly { readonly id: string; readonly line: string; readonly note: string; readonly start: number; readonly end: number }[];
  }[];
}

export function frameView(frame: FrameSpec, lang: 'tr' | 'en'): FrameView {
  const { bytes, spans } = encodeFrame(frame);
  const layers = frame.map((spec, layer) => {
    const def = LAYERS[spec.layer] as LayerDef;
    return {
      title: def.title(spec.values),
      fields: def.fields.map((f) => {
        const span = spans.find((s) => s.layer === layer && s.field === f.key) as FieldSpan;
        return { id: `${layer}.${f.key}`, line: fieldLine(f, spec.values[f.key] as FieldValue), note: f[lang], start: span.start, end: span.end };
      }),
    };
  });
  return { bytes, layers };
}
