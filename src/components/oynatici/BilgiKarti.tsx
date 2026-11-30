import type { ReactNode } from 'react';
import { fill, type UiStrings } from '@/i18n/ui.ts';

export type CardContent =
  | { readonly kind: 'device'; readonly title: string; readonly text: string; readonly ip?: string; readonly mac?: string; readonly extra?: string }
  | { readonly kind: 'cable'; readonly title: string; readonly from: string; readonly port: number }
  | { readonly kind: 'packet'; readonly title: string; readonly layers: readonly string[] };

// Sahnede seçilen parçanın kısa açıklaması; sahnenin hemen altında açılır, telefonda da göz önünde kalır.
// controls: deney masasında seçilen parçayı değiştiren düğmeler.
export default function BilgiKarti({ content, ui, onClose, controls }: { content: CardContent | null; ui: UiStrings; onClose: () => void; controls?: ReactNode }) {
  return (
    <div className="panel bilgi" aria-live="polite" hidden={!content}>
      {content && (
        <div className="bilgi-govde">
          <div className="bilgi-baslik">
            <h3>{content.title}</h3>
            <button type="button" className="kapat" onClick={onClose} aria-label={ui.closeCard}>
              ×
            </button>
          </div>
          {/* Deney düğmeleri başlığın hemen altında durur; kartın kaydırılması gerekmeden görünür. */}
          {controls}
          {content.kind === 'device' && (
            <>
              <p>{content.text}</p>
              {(content.ip || content.mac) && (
                <dl>
                  {content.ip && (
                    <>
                      <dt>{ui.ipAddress}</dt>
                      <dd className="mono">{content.ip}</dd>
                    </>
                  )}
                  {content.mac && (
                    <>
                      <dt>{ui.macAddress}</dt>
                      <dd className="mono">{content.mac}</dd>
                    </>
                  )}
                </dl>
              )}
              {content.extra && <p>{content.extra}</p>}
            </>
          )}
          {content.kind === 'cable' && <p>{fill(ui.cableInfo, { from: content.from, port: content.port })}</p>}
          {content.kind === 'packet' && (
            <>
              <p>{ui.packetInfo}</p>
              <ul className="mono">
                {content.layers.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
