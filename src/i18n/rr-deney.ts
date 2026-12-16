// Round robin deneyinin metinleri. Adım anahtarları src/lib/rr.ts'teki aşamalardan gelir.
export const rrLabTexts = {
  tr: {
    and: 've',
    hint: 'Kuyruğa, işlemciye, çizelgeye ya da tabloya tıklayıp dilimin uzunluğunu ve bağlam değiştirmenin bedelini değiştir.',
    names: {},
    foot: {
      hazir: 'Dilim dolunca zamanlayıcı kesmesi işi en sona gönderir.',
      calisma: 'Kısa dilim yanıtı hızlandırır ama geçiş sayısını artırır.',
    },
    controls: {
      levers: {
        dilim: { label: 'Dilim', options: { '1': '1 ms', '2': '2 ms', '4': '4 ms', '8': '8 ms' } },
        gecis: { label: 'Bağlam değiştirme', options: { '0': 'bedelsiz', '1': '1 ms' } },
      },
      now: 'Ortalamalar: {r}.',
      table: 'Dilimler',
      cells: { olcut: 'yanıt {r}, dönüş {t}, işlemci %{u}' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Çalışma',
      hazir: 'Dört iş var; çalışma süreleri {list}.',
      'hazir-dilim': 'Her iş en çok {q} ms çalışır, sonra kuyruğun sonuna döner.',
      'hazir-gecis0': 'Bir işten ötekine geçmek zaman almıyor sayılır.',
      'hazir-gecis1': 'Bir işten ötekine her geçiş 1 ms sürer.',
      sonuc: 'Hepsi {e} ms sonra biter; {s} bağlam değişimi oldu.',
      'sonuc-ort': 'Ortalama yanıt {r} ms, dönüş {t} ms; işlemci %{u} dolu.',
      'sonuc-fcfs': 'Dilim en uzun işten de uzun olduğu için hiçbir iş kesilmedi; round robin FCFS gibi çalıştı.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the queue, the CPU, the chart or the table to change the length of the slice and the cost of a context switch.',
    names: {},
    foot: {
      hazir: 'When the slice ends a timer interrupt sends the job back.',
      calisma: 'A short slice speeds up response but adds switches.',
    },
    controls: {
      levers: {
        dilim: { label: 'Slice', options: { '1': '1 ms', '2': '2 ms', '4': '4 ms', '8': '8 ms' } },
        gecis: { label: 'Context switch', options: { '0': 'free', '1': '1 ms' } },
      },
      now: 'Averages: {r}.',
      table: 'Slices',
      cells: { olcut: 'response {r}, turnaround {t}, CPU {u}%' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Run',
      hazir: 'There are four jobs; their bursts are {list}.',
      'hazir-dilim': 'Each job runs at most {q} ms, then goes to the back of the queue.',
      'hazir-gecis0': 'Moving from one job to another is taken as free.',
      'hazir-gecis1': 'Every switch between jobs takes 1 ms.',
      sonuc: 'All finish after {e} ms; there were {s} context switches.',
      'sonuc-ort': 'Average response is {r} ms and turnaround {t} ms; the CPU is {u}% busy.',
      'sonuc-fcfs': 'The slice is longer than the longest job, so no job was preempted; round robin worked like FCFS.',
    },
  },
} as const;
