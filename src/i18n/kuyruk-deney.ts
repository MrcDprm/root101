// Çok düzeyli kuyruk deneyinin metinleri. Adım anahtarları src/lib/kuyruk.ts'teki aşamalardan gelir.
export const kuyrukLabTexts = {
  tr: {
    and: 've',
    hint: 'Kuyruğa, işlemciye, çizelgeye ya da tabloya tıklayıp kuyruk yapısını ve kısa işlerin geliş sıklığını değiştir.',
    names: {},
    foot: {
      hazir: 'Üst kuyrukta iş varken alt kuyruk çalışmaz.',
      calisma: 'Tablodaki Kuyruk sütunu işin şimdiki düzeyidir.',
    },
    controls: {
      levers: {
        yapi: { label: 'Kuyruk yapısı', options: { sabit: 'sabit', geri: 'geri beslemeli', yukseltme: 'yükseltmeli' } },
        gelis: { label: 'Kısa işler', options: { seyrek: 'seyrek', sik: 'art arda' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Kuyruk yapıları',
      cells: { olcut: "U {u} ms bekler, K'lar ortalama {k}" },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Çalışma',
      hazir: 'U 6 ms süren toplu bir iş, K1, K2 ve K3 3 ms süren etkileşimli işler.',
      'hazir-gelis': "K'lar {t} ms anlarında geliyor.",
      'hazir-sabit': "K'lar üst kuyrukta, U alt kuyrukta sabit kalır.",
      'hazir-geri': 'Herkes üst kuyrukta başlar; dilimini dolduran iş bir alta iner.',
      'hazir-yukseltme': "Dilimini dolduran iş bir alta iner ve her {b} ms'de bütün işler üst kuyruğa çıkar.",
      sonuc: "Sıra {o} olur; U {u} ms, K'lar ortalama {k} ms bekler.",
      'sonuc-dusme': 'U {t} ms anında alt kuyruğa indi.',
      'sonuc-yukselme': 'U {t} ms anında yeniden üst kuyruğa çıktı.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the queue, the CPU, the chart or the table to change the queue design and how often the short jobs come.',
    names: {},
    foot: {
      hazir: 'The bottom queue runs only when the top queue is empty.',
      calisma: "The table's Queue column is the job's current level.",
    },
    controls: {
      levers: {
        yapi: { label: 'Queue design', options: { sabit: 'fixed', geri: 'feedback', yukseltme: 'with boost' } },
        gelis: { label: 'Short jobs', options: { seyrek: 'spread out', sik: 'back to back' } },
      },
      now: 'Result: {r}.',
      table: 'Queue designs',
      cells: { olcut: 'U waits {u} ms, K average {k}' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Run',
      hazir: 'U is a 6 ms batch job, K1, K2 and K3 are 3 ms interactive jobs.',
      'hazir-gelis': 'The K jobs arrive at {t} ms.',
      'hazir-sabit': 'The K jobs stay in the top queue and U in the bottom queue.',
      'hazir-geri': 'Everyone starts in the top queue; a job that uses its whole slice moves one down.',
      'hazir-yukseltme': 'A job that uses its whole slice moves one down, and every {b} ms all jobs move to the top queue.',
      sonuc: 'The order is {o}; U waits {u} ms and the K jobs {k} ms on average.',
      'sonuc-dusme': 'U moved to the bottom queue at {t} ms.',
      'sonuc-yukselme': 'U moved back to the top queue at {t} ms.',
    },
  },
} as const;
