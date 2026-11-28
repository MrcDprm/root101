import type { UiStrings } from '@/i18n/ui.ts';
import type { TerminalView } from '@/lib/ag.ts';

// Bir cihazın terminali; vurgulu satır o adımda eklenen satırdır.
export default function TerminalPaneli({ term, ui }: { term: TerminalView; ui: UiStrings }) {
  return (
    <div className="panel terminal">
      <h3>
        {ui.terminal} {term.title}
      </h3>
      <pre>
        {term.lines.map((line, i) => (
          <span key={i} className={i === term.highlight ? 'vurgu' : undefined}>
            {line}
            {'\n'}
          </span>
        ))}
      </pre>
    </div>
  );
}
