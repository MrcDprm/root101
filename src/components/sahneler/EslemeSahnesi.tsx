import { INK, Pick, SIGNAL, type Selection } from '@root101/cizim';
import { band, chipRects, COVERS, MAP, mapHeight, osiBox, osiPart, tcpBox, tcpipPart, tcpNameRect, TCPIP_LAYERS, type MappingSpec, type TcpIpLayer } from '@/lib/esleme.ts';
import { OSI_LAYERS } from '@/lib/osi.ts';

const MUTED = '#55616d';
const HIGHLIGHT = '#2f6fd0';
const MONO = 'var(--font-mono)';
const UI = 'var(--font-ui)';

// Bant ve TCP/IP kutusu renkleri aşağıdan yukarı: yığın sahnesindeki başlık bloklarıyla aynı sıra. Ağ erişimi mor,
// internet yeşil, taşıma mavi, uygulama turuncu; kapsüllemede Ethernet bloğu da mor, IP bloğu da yeşildir.
const FILL: Readonly<Record<TcpIpLayer, string>> = { 'ag-erisimi': '#ece2f6', internet: '#d7f0de', tasima: '#d6e6f8', uygulama: '#fbe5cc' };

// Solda OSI'nin yedi, sağda TCP/IP'nin dört katmanı ve aralarındaki eşleme bantları.
export default function EslemeSahnesi({
  spec,
  focus,
  names,
  selection,
  title,
}: {
  spec: MappingSpec;
  focus: TcpIpLayer | null;
  names: Readonly<Record<string, string>>;
  selection: Selection;
  title: string;
}) {
  const lit = new Set<string>(focus ? [tcpipPart(focus), ...COVERS[focus].map(osiPart)] : []);
  const selected = selection.selected;
  const selectedRect = (() => {
    if (!selected) return null;
    const i = OSI_LAYERS.findIndex((l) => osiPart(l) === selected);
    if (i >= 0) return osiBox(i);
    const t = TCPIP_LAYERS.find((l) => tcpipPart(l) === selected);
    return t ? tcpBox(t) : null;
  })();
  // Bu işte kullanılmayan katman kesik çizgiyle çizilir; seçili adımın katmanı sarı kenarlıkla işaretlenir.
  const stroke = (id: string) => (lit.has(id) ? { stroke: SIGNAL.request, strokeWidth: 3 } : { stroke: INK, strokeWidth: 1.4 });
  const dash = (id: string) => ((spec.protocols[id] ?? []).length === 0 ? '5 4' : undefined);

  return (
    <svg viewBox={`0 0 ${MAP.width} ${mapHeight}`} role="group" aria-label={title} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <text x={MAP.osiX + MAP.osiWidth / 2} y={30} textAnchor="middle" fontFamily={UI} fontWeight={650} fontSize={14} fill={INK}>
        OSI
      </text>
      <text x={MAP.tcpX + MAP.tcpWidth / 2} y={30} textAnchor="middle" fontFamily={UI} fontWeight={650} fontSize={14} fill={INK}>
        TCP/IP
      </text>

      {TCPIP_LAYERS.map((l) => {
        const r = band(l);
        return <rect key={`bant-${l}`} x={r.x} y={r.y} width={r.width} height={r.height} fill={FILL[l]} opacity={focus === l ? 1 : 0.55} />;
      })}

      {OSI_LAYERS.map((l, i) => {
        const id = osiPart(l);
        const r = osiBox(i);
        const protocols = spec.protocols[id] ?? [];
        return (
          <Pick key={id} id={id} selection={selection}>
            <g data-odak={focus && COVERS[focus][0] === l ? '' : undefined}>
              <rect x={r.x} y={r.y} width={r.width} height={r.height} rx={6} fill="#fff" strokeDasharray={dash(id)} {...stroke(id)} />
              {/* Sondaki boşluk çizilmez; ekran okuyucu ve axe kutudaki yazıları birleştirirken sözcükleri ayırır. */}
              <text x={r.x + r.width / 2} y={r.y + 21} textAnchor="middle" fontFamily={UI} fontWeight={600} fontSize={MAP.nameFont} fill={INK}>
                {`${names[id] ?? l} `}
              </text>
              <text x={r.x + r.width / 2} y={r.y + 39} textAnchor="middle" fontFamily={MONO} fontSize={MAP.protoFont} fill={MUTED}>
                {protocols.length > 0 ? protocols.join(', ') : '–'}
              </text>
            </g>
          </Pick>
        );
      })}

      {TCPIP_LAYERS.map((l) => {
        const id = tcpipPart(l);
        const r = tcpBox(l);
        const name = tcpNameRect(l, names[id] ?? l);
        const chips = chipRects(l, spec.protocols[id] ?? []);
        return (
          <Pick key={id} id={id} selection={selection}>
            <g>
              <rect x={r.x} y={r.y} width={r.width} height={r.height} rx={6} fill={FILL[l]} strokeDasharray={dash(id)} {...stroke(id)} />
              <text x={name.x} y={name.y + name.height - 1} fontFamily={UI} fontWeight={650} fontSize={MAP.nameFont} fill={INK}>
                {`${names[id] ?? l} `}
              </text>
              {chips.length === 0 && (
                <text x={name.x} y={r.y + 41} fontFamily={MONO} fontSize={MAP.protoFont} fill={MUTED}>
                  –
                </text>
              )}
              {chips.map((c) => (
                <g key={c.text}>
                  <rect x={c.rect.x} y={c.rect.y} width={c.rect.width} height={c.rect.height} rx={4} fill="#fff" stroke={INK} strokeWidth={1} />
                  <text x={c.rect.x + c.rect.width / 2} y={c.rect.y + 13} textAnchor="middle" fontFamily={MONO} fontSize={MAP.protoFont} fill={INK}>
                    {`${c.text} `}
                  </text>
                </g>
              ))}
            </g>
          </Pick>
        );
      })}

      {selectedRect && (
        <rect
          x={selectedRect.x - 3}
          y={selectedRect.y - 3}
          width={selectedRect.width + 6}
          height={selectedRect.height + 6}
          rx={7}
          fill="none"
          stroke={HIGHLIGHT}
          strokeWidth={2}
          pointerEvents="none"
        />
      )}
    </svg>
  );
}
