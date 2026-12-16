// Planlama ölçütleri deneyinin metinleri. Adım anahtarları src/lib/olcut.ts'teki aşamalardan gelir.
export const olcutLabTexts = {
  tr: {
    and: 've',
    hint: 'Kuyruğa, işlemciye, çizelgeye ya da tabloya tıklayıp planlama yöntemini ve bağlam değiştirmenin bedelini değiştir.',
    names: {},
    foot: {
      hazir: 'Dönüş bitiş eksi geliş, bekleme dönüş eksi çalışmadır.',
      calisma: 'Yanıt, işin ilk kez işlemciye çıkana kadar beklediği süredir.',
    },
    controls: {
      levers: {
        yontem: { label: 'Yöntem', options: { fcfs: 'FCFS', sjf: 'SJF', rr: 'Round robin' } },
        gecis: { label: 'Bağlam değiştirme', options: { '0': 'bedelsiz', '1': '1 ms' } },
      },
      now: 'Ortalamalar: {r}.',
      table: 'Yöntemler',
      cells: { olcut: 'dönüş {t}, yanıt {r}, işlemci %{u}' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Çalışma',
      hazir: 'Dört iş art arda geliyor; çalışma süreleri {list}.',
      'hazir-fcfs': 'İşlemci işleri geliş sırasıyla alır ve biri bitmeden ötekine geçmez.',
      'hazir-sjf': 'İşlemci boşalınca kuyruktaki en kısa işi seçer.',
      'hazir-rr': 'Her iş en çok {q} ms çalışır, sonra kuyruğun sonuna döner.',
      'hazir-gecis0': 'Bir işten ötekine geçmek zaman almıyor sayılır.',
      'hazir-gecis1': 'Bir işten ötekine her geçiş 1 ms sürer; o sırada hiçbir iş çalışmaz.',
      sonuc: '{n} iş {e} ms sonra biter; verim ms başına {x} iş, işlemci %{u} dolu.',
      'sonuc-ort': 'Ortalama dönüş {t} ms, bekleme {w} ms, yanıt {r} ms.',
      'sonuc-gecis': '{s} bağlam değişimi toplam {g} ms götürdü.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the queue, the CPU, the chart or the table to change the scheduling method and the cost of a context switch.',
    names: {},
    foot: {
      hazir: 'Turnaround is finish minus arrival; waiting is that minus burst.',
      calisma: 'Response is how long a job waits before it first gets the CPU.',
    },
    controls: {
      levers: {
        yontem: { label: 'Method', options: { fcfs: 'FCFS', sjf: 'SJF', rr: 'Round robin' } },
        gecis: { label: 'Context switch', options: { '0': 'free', '1': '1 ms' } },
      },
      now: 'Averages: {r}.',
      table: 'Methods',
      cells: { olcut: 'turnaround {t}, response {r}, CPU {u}%' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Run',
      hazir: 'Four jobs arrive one after another; their bursts are {list}.',
      'hazir-fcfs': 'The CPU takes jobs in arrival order and never leaves one before it ends.',
      'hazir-sjf': 'When the CPU is free it picks the shortest job in the queue.',
      'hazir-rr': 'Each job runs at most {q} ms, then goes to the back of the queue.',
      'hazir-gecis0': 'Moving from one job to another is taken as free.',
      'hazir-gecis1': 'Every switch between jobs takes 1 ms, and no job runs meanwhile.',
      sonuc: '{n} jobs finish after {e} ms; throughput is {x} jobs per ms and the CPU is {u}% busy.',
      'sonuc-ort': 'Average turnaround {t} ms, waiting {w} ms, response {r} ms.',
      'sonuc-gecis': '{s} context switches took {g} ms in total.',
    },
  },
} as const;
