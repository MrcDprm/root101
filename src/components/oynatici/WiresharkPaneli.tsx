import { useEffect, useState } from 'react';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import { hexRows, type FrameView } from '@/lib/cerceve.ts';

// Sahnede kablodaki çerçeve, Wireshark'ta göründüğü gibi: katman ağacı ve bayt dökümü.
// Bir alan seçilince baytları dökümde işaretlenir ve alanın kısa açıklaması görünür.
function useSmallScreen(): boolean {
  const [small, setSmall] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 560px)');
    const update = () => setSmall(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return small;
}

export default function WiresharkPaneli({ frame, ui }: { frame: FrameView | undefined; ui: UiStrings }) {
  const [selected, setSelected] = useState<string | null>(null);
  const perRow = useSmallScreen() ? 8 : 16;
  const field = frame?.layers.flatMap((l) => l.fields).find((f) => f.id === selected);

  return (
    <div className="panel wireshark">
      <h3>
        {ui.wireshark}
        {frame && <span className="olcu"> {fill(ui.frameBytes, { n: frame.bytes.length })}</span>}
      </h3>
      {!frame ? (
        <p className="bos">{ui.noFrame}</p>
      ) : (
        <div className="ws-govde">
          <div className="ws-agac">
            {frame.layers.map((layer) => (
              <details key={layer.title} open>
                <summary>{layer.title}</summary>
                <ul>
                  {layer.fields.map((f) => (
                    <li key={f.id}>
                      <button
                        type="button"
                        aria-pressed={selected === f.id}
                        onClick={() => setSelected(selected === f.id ? null : f.id)}
                      >
                        {f.line}
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
            <p className="ws-not" aria-live="polite">
              {field ? field.note : ui.pickField}
            </p>
          </div>
          <pre className="ws-dokum" aria-hidden="true">
            {hexRows(frame.bytes, perRow).map((row) => (
              <span key={row.offset}>
                <span className="ofset">{row.offset}</span>
                {row.cells.map((c) => {
                  const inField = !!field && c.index >= field.start && c.index < field.end;
                  // Alanın içindeki baytlar arasındaki boşluk da işaretlenir, alanın önündeki boşluk işaretlenmez.
                  const joined = inField && c.index > (field?.start ?? 0);
                  return (
                    <span key={c.index}>
                      <span className={joined ? 'secili' : undefined}> </span>
                      <span className={inField ? 'secili' : undefined}>{c.hex}</span>
                    </span>
                  );
                })}
                {'\n'}
              </span>
            ))}
          </pre>
        </div>
      )}
    </div>
  );
}
