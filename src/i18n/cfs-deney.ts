// Linux CFS deneyinin metinleri. Adım anahtarları src/lib/cfs.ts'teki aşamalardan gelir.
export const cfsLabTexts = {
  tr: {
    and: 've',
    hint: "Ağaca, işlemciye, çizelgeye ya da tabloya tıklayıp B'nin nice değerini ve yeni gelen işin başlangıç vruntime'ını değiştir.",
    names: {},
    foot: {
      hazir: "1 ms çalışan işin vruntime'ı 1024 bölü ağırlık kadar artar.",
      calisma: "Planlayıcı hep vruntime'ı en küçük işi seçer.",
    },
    controls: {
      levers: {
        nice: { label: "B'nin nice değeri", options: { '0': '0', '5': '5', '-5': '-5' } },
        yeni: { label: "C'nin başlangıcı", options: { min: 'min_vruntime', sifir: 'sıfır' } },
      },
      now: 'Paylar: {r}.',
      table: 'Paylar',
      cells: { pay: 'A %{a}, B %{b}, C %{c}' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Çalışma',
      hazir: "A ile B hep çalışmaya hazır. A'nın nice değeri 0, B'ninki {n}; B'nin ağırlığı {w}.",
      'hazir-min': "C {t} ms anında gelir ve o anki en küçük vruntime ile başlar.",
      'hazir-sifir': "C {t} ms anında gelir ve vruntime'ı sıfırdan başlar.",
      sonuc: '{e} ms sonunda, geldiklerinden beri aldıkları paylar A %{a}, B %{b} ve C %{c} olur.',
      'sonuc-vr': "Son vruntime'lar A {a}, B {b}, C {c}.",
      'sonuc-tekel': 'C gelince {k} ms boyunca kesintisiz çalıştı.',
    },
  },
  en: {
    and: 'and',
    hint: "Click the tree, the CPU, the chart or the table to change B's nice value and the vruntime the newcomer starts with.",
    names: {},
    foot: {
      hazir: "A job's vruntime grows by 1024 over its weight per ms.",
      calisma: 'The scheduler always picks the smallest vruntime.',
    },
    controls: {
      levers: {
        nice: { label: "B's nice value", options: { '0': '0', '5': '5', '-5': '-5' } },
        yeni: { label: "C's start", options: { min: 'min_vruntime', sifir: 'zero' } },
      },
      now: 'Shares: {r}.',
      table: 'Shares',
      cells: { pay: 'A {a}%, B {b}%, C {c}%' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Run',
      hazir: "A and B are always ready to run. A's nice value is 0, B's is {n}; B's weight is {w}.",
      'hazir-min': 'C arrives at {t} ms and starts with the smallest vruntime at that moment.',
      'hazir-sifir': 'C arrives at {t} ms and its vruntime starts from zero.',
      sonuc: 'After {e} ms, the shares since each arrival are A {a}%, B {b}% and C {c}%.',
      'sonuc-vr': 'The final vruntimes are A {a}, B {b} and C {c}.',
      'sonuc-tekel': 'Once C arrived it ran {k} ms without a break.',
    },
  },
} as const;
