// FCFS ve SJF deneyinin metinleri. Adım anahtarları src/lib/sjf.ts'teki aşamalardan gelir.
export const sjfLabTexts = {
  tr: {
    and: 've',
    hint: 'Kuyruğa, işlemciye, çizelgeye ya da tabloya tıklayıp yöntemi ve işlerin geliş biçimini değiştir.',
    names: {},
    foot: {
      hazir: 'Kuyruktaki her işin yanında kalan çalışma süresi yazar.',
      calisma: 'Uzun iş öndeyse kısa işler arkasında birikir.',
    },
    controls: {
      levers: {
        yontem: { label: 'Yöntem', options: { fcfs: 'FCFS', sjf: 'SJF', srtf: 'SRTF' } },
        gelis: { label: 'Geliş', options: { ayni: 'hepsi 0 ms', farkli: 'birer ms arayla' } },
      },
      now: 'Ortalamalar: {r}.',
      table: 'Yöntemler',
      cells: { olcut: 'bekleme {w}, dönüş {t}' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Çalışma',
      hazir: 'Dört iş var; çalışma süreleri {list}.',
      'hazir-ayni': 'Hepsi 0 ms anında geliyor.',
      'hazir-farkli': 'A 0 ms anında, ötekiler birer ms arayla geliyor.',
      'hazir-fcfs': 'İşlemci işleri geliş sırasıyla alır.',
      'hazir-sjf': 'İşlemci boşalınca en kısa işi seçer, çalışanı kesmez.',
      'hazir-srtf': 'Kalan süresi daha kısa bir iş gelirse çalışan iş kesilir.',
      sonuc: 'Sıra {o} olur; ortalama bekleme {w} ms, dönüş {t} ms.',
      'sonuc-kesme': 'Çalışan iş {k} kez kesildi; ortalama yanıt {r} ms.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the queue, the CPU, the chart or the table to change the method and how the jobs arrive.',
    names: {},
    foot: {
      hazir: 'Each job in the queue shows its remaining burst.',
      calisma: 'When a long job is in front, short jobs pile up behind it.',
    },
    controls: {
      levers: {
        yontem: { label: 'Method', options: { fcfs: 'FCFS', sjf: 'SJF', srtf: 'SRTF' } },
        gelis: { label: 'Arrival', options: { ayni: 'all at 0 ms', farkli: 'one ms apart' } },
      },
      now: 'Averages: {r}.',
      table: 'Methods',
      cells: { olcut: 'waiting {w}, turnaround {t}' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Run',
      hazir: 'There are four jobs; their bursts are {list}.',
      'hazir-ayni': 'All of them arrive at 0 ms.',
      'hazir-farkli': 'A arrives at 0 ms and the others one ms apart.',
      'hazir-fcfs': 'The CPU takes jobs in arrival order.',
      'hazir-sjf': 'When the CPU is free it picks the shortest job and never preempts.',
      'hazir-srtf': 'If a job with a shorter remaining time arrives, the running job is preempted.',
      sonuc: 'The order is {o}; average waiting is {w} ms and turnaround {t} ms.',
      'sonuc-kesme': 'The running job was preempted {k} times; average response is {r} ms.',
    },
  },
} as const;
