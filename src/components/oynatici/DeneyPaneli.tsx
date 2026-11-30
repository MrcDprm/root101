import type { SceneState } from '@root101/cekirdek';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import { labOptions, SPARE, type LabAction, type LabConfig, type PingPair } from '@/lib/deney.ts';

interface Props {
  readonly lab: LabConfig;
  // Seçilen cihaz ya da kablo.
  readonly target: string;
  // Dallanılacak adımın sahne durumu; hangi işlemlerin yapılabileceği buna göre belirlenir.
  readonly state: SceneState;
  readonly name: (id: string) => string;
  readonly ui: UiStrings;
  // Aynı anda gönderme açıkken seçilen ping'ler hemen gitmez, listeye eklenir.
  readonly together: boolean;
  readonly onTogether: (on: boolean) => void;
  readonly queue: readonly PingPair[];
  readonly onQueue: (queue: readonly PingPair[]) => void;
  readonly onAction: (action: LabAction) => void;
}

// Sahnede seçilen parçanın deney düğmeleri. Elektronik deney setindeki gibi parçayı seçen kişi onu değiştirir;
// ders o adımdan kullanıcının yaptığı işlemle devam eder.
export default function DeneyPaneli({ lab, target, state, name, ui, together, onTogether, queue, onQueue, onAction }: Props) {
  const options = labOptions(lab, state);
  const host = lab.hosts.find((h) => h.id === target) ?? lab.hosts.find((h) => h.cable === target);
  const isBox = target === lab.box;
  if (!host && !isBox) return null;
  const pairName = (p: PingPair) => `${name(p.from)} → ${p.to === SPARE ? lab.spareIp : name(p.to)}`;

  const ping = (to: string) => {
    if (!host) return;
    const pair = { from: host.id, to };
    if (together) {
      // Listede bir gönderen yalnızca bir kez bulunur; aynı cihazın yeni seçimi eskisinin yerine geçer.
      onQueue([...queue.filter((p) => p.from !== host.id), pair]);
      return;
    }
    onAction({ type: 'ping', pairs: [pair] });
  };

  return (
    <div className="deney" role="group" aria-label={ui.labTry}>
      {host && target === host.id && (
        <>
          <p className="deney-baslik">{ui.labPingTo}</p>
          <div className="deney-secenekler">
            {options.targets(host.id).map((to) => (
              <button key={to} type="button" className="deney-dugme" onClick={() => ping(to)}>
                {to === SPARE ? fill(ui.labSpare, { ip: lab.spareIp }) : name(to)}
              </button>
            ))}
          </div>
          <label className="deney-kutu">
            <input type="checkbox" checked={together} onChange={(e) => onTogether(e.target.checked)} />
            {ui.labTogether}
          </label>
          {queue.length > 0 && (
            <div className="deney-liste">
              <p>{fill(ui.labQueued, { list: queue.map(pairName).join(', ') })}</p>
              <div className="deney-secenekler">
                <button type="button" className="deney-dugme birincil" onClick={() => onAction({ type: 'ping', pairs: queue })}>
                  {ui.labSendTogether}
                </button>
                <button type="button" className="deney-dugme" onClick={() => onQueue([])}>
                  {ui.labClearQueue}
                </button>
              </div>
            </div>
          )}
          <div className="deney-secenekler">
            {options.arpSize(host.id) > 0 && (
              <button type="button" className="deney-dugme" onClick={() => onAction({ type: 'clearArp', host: host.id })}>
                {ui.labClearArp}
              </button>
            )}
            <button type="button" className="deney-dugme" onClick={() => onAction({ type: 'plug', host: host.id, plugged: !options.plugged(host.id) })}>
              {options.plugged(host.id) ? ui.labUnplug : ui.labPlug}
            </button>
          </div>
        </>
      )}
      {host && target === host.cable && (
        <div className="deney-secenekler">
          <button type="button" className="deney-dugme" onClick={() => onAction({ type: 'plug', host: host.id, plugged: !options.plugged(host.id) })}>
            {options.plugged(host.id) ? ui.labUnplug : ui.labPlug}
          </button>
        </div>
      )}
      {isBox && (
        <>
          <p className="deney-baslik">{ui.labBox}</p>
          <div className="deney-secenekler" role="radiogroup" aria-label={ui.labBox}>
            {(['hub', 'switch'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={options.hub === (m === 'hub')}
                className="deney-dugme"
                onClick={() => options.hub !== (m === 'hub') && onAction({ type: 'model', model: m })}
              >
                {m === 'hub' ? 'Hub' : 'Switch'}
              </button>
            ))}
          </div>
          <div className="deney-secenekler">
            {!options.hub && options.tableSize > 0 && (
              <button type="button" className="deney-dugme" onClick={() => onAction({ type: 'clearTable' })}>
                {ui.labClearTable}
              </button>
            )}
            <button type="button" className="deney-dugme" onClick={() => onAction({ type: 'wait', seconds: lab.agingSeconds })}>
              {fill(ui.labWait, { n: lab.agingSeconds })}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
