// Öncelikli planlama deneyinin metinleri. Adım anahtarları src/lib/oncelik.ts'teki aşamalardan gelir.
export const oncelikLabTexts = {
  tr: {
    and: 've',
    hint: 'Kuyruğa, işlemciye, çizelgeye ya da tabloya tıklayıp kesmeyi ve yaşlanmayı değiştir.',
    names: {},
    foot: {
      hazir: 'Küçük sayı yüksek önceliktir; kuyrukta ö ile yazılır.',
      calisma: 'Düşük öncelikli iş, yüksek öncelikliler geldikçe bekler.',
    },
    controls: {
      levers: {
        kesme: { label: 'Kesme', options: { kesmez: 'kesmez', kesen: 'keser' } },
        yaslanma: { label: 'Yaşlanma', options: { '0': 'yok', '2': 'her 2 ms' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Kesme ve yaşlanma',
      cells: { olcut: 'B {b} ms bekler, ortalama {w}' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Çalışma',
      hazir: 'Dört işin öncelikleri {list}; küçük sayı önce çalışır.',
      'hazir-kesmez': 'Çalışan iş, daha yüksek öncelikli biri gelse de bitene kadar bırakılmaz.',
      'hazir-kesen': 'Daha yüksek öncelikli bir iş gelince çalışan iş kesilir.',
      'hazir-yaslanmasiz': 'Öncelikler hiç değişmez.',
      'hazir-yaslanma': 'Kuyrukta her {a} ms bekleyen işin önceliği bir artar.',
      sonuc: 'Sıra {o} olur; B {b} ms bekler, ortalama bekleme {w} ms.',
      'sonuc-kesme': 'Çalışan iş {k} kez kesildi.',
      'sonuc-yaslanma': 'B {t} ms anında en yüksek önceliğe ulaştı.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the queue, the CPU, the chart or the table to change preemption and aging.',
    names: {},
    foot: {
      hazir: 'A smaller number is a higher priority; p in the queue.',
      calisma: 'A low priority job waits while higher ones keep coming.',
    },
    controls: {
      levers: {
        kesme: { label: 'Preemption', options: { kesmez: 'none', kesen: 'preempts' } },
        yaslanma: { label: 'Aging', options: { '0': 'none', '2': 'every 2 ms' } },
      },
      now: 'Result: {r}.',
      table: 'Preemption and aging',
      cells: { olcut: 'B waits {b} ms, average {w}' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Run',
      hazir: 'The four jobs have priorities {list}; a smaller number runs first.',
      'hazir-kesmez': 'A running job is never stopped, even if a higher priority job arrives.',
      'hazir-kesen': 'When a higher priority job arrives the running job is preempted.',
      'hazir-yaslanmasiz': 'Priorities never change.',
      'hazir-yaslanma': 'A job gets one step higher for every {a} ms it waits in the queue.',
      sonuc: 'The order is {o}; B waits {b} ms and average waiting is {w} ms.',
      'sonuc-kesme': 'The running job was preempted {k} times.',
      'sonuc-yaslanma': 'B reached the top priority at {t} ms.',
    },
  },
} as const;
