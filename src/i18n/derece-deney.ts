// Risk derecelendirme deneyinin metinleri. Adım anahtarları src/lib/derece.ts'teki aşamalardan gelir.
export const dereceLabTexts = {
  tr: {
    and: 've',
    hint: 'Puanlanan bulguya, tabloya, çubuklara ya da kayda tıklayıp sunucunun yerini ve faturalardaki veriyi değiştir.',
    names: {},
    foot: {
      hazir: 'Temel puan, bulgunun nerede olduğunu bilmez.',
      calisma: 'Sırayı belirleyen, ortamla birlikte hesaplanan puandır.',
    },
    controls: {
      levers: {
        sunucu: { label: 'Sunucunun yeri', options: { canli: 'internete açık', yalitik: 'yalıtık deneme ağı' } },
        veri: { label: 'Faturalar', options: { gercek: 'gerçek müşteri', deneme: 'deneme verisi' } },
      },
      now: 'İlk iş: {r}.',
      table: 'Önce düzeltilecek bulgu',
      cells: { sunucu: 'sunucu, {n}', fatura: 'fatura, {n}' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Puanlama',
      hazir: 'Raporda üç bulgu var: güncellenmemiş bir sunucu, başkasının faturasını gösteren bir sayfa ve eksik bir güvenlik başlığı. CVSS 3.1 temel puanları sırayla {a}, {b} ve {c}.',
      'hazir-canli': 'Güncellenmemiş sunucu internete açık ve sıradan önemde veri tutuyor.',
      'hazir-yalitik': 'Güncellenmemiş sunucu yalıtık bir deneme ağında; yalnız komşu ağdan ulaşılıyor ve üstünde önemli bir şey yok.',
      'hazir-gercek': 'Fatura sayfasında gerçek müşterilerin kayıtları var.',
      'hazir-deneme': 'Fatura sayfasında yalnız uydurma deneme kayıtları var.',
      'sonuc-canli-gercek': 'Sunucu {x} puanda kaldı. Fatura sayfası gerçek müşteri verisi tuttuğu için {b} yerine {y} oldu ve yüksek dereceye çıktı. İlk iş yine sunucu, ama fatura artık bekletilemez.',
      'sonuc-canli-deneme': 'Sunucu {x} puanla ilk sırada. Fatura sayfasındaki kayıtlar uydurma olduğu için puanı {y} oldu; açık gerçek, ama acelesi az.',
      'sonuc-yalitik-gercek': 'Sıra değişti. Sunucu {a} yerine {x}, fatura sayfası {b} yerine {y} aldı. Temel puana bakan biri önce internetten ulaşılamayan sunucuyla uğraşır, müşteri verisi açıkta kalırdı.',
      'sonuc-yalitik-deneme': 'İki puan da düştü: sunucu {x}, fatura {y}. İlk iş yine sunucu, ama ikisi de acil değil; olağan bakım takvimine alınabilir.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the finding being rated, the table, the bars or the log to change where the server is and which data the invoices hold.',
    names: {},
    foot: {
      hazir: 'A base score does not know where the finding is.',
      calisma: 'The order comes from the score computed with the environment.',
    },
    controls: {
      levers: {
        sunucu: { label: 'Place of the server', options: { canli: 'open to the internet', yalitik: 'isolated test network' } },
        veri: { label: 'Invoices', options: { gercek: 'real customers', deneme: 'test data' } },
      },
      now: 'First job: {r}.',
      table: 'Finding to fix first',
      cells: { sunucu: 'server, {n}', fatura: 'invoice, {n}' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Rating',
      hazir: 'The report has three findings: an outdated server, a page that shows the invoice of someone else and a missing security header. Their CVSS 3.1 base scores are {a}, {b} and {c}, in that order.',
      'hazir-canli': 'The outdated server is open to the internet and holds data of ordinary importance.',
      'hazir-yalitik': 'The outdated server is in an isolated test network; it is reached only from the adjacent network and nothing important is on it.',
      'hazir-gercek': 'The invoice page holds the records of real customers.',
      'hazir-deneme': 'The invoice page holds only made-up test records.',
      'sonuc-canli-gercek': 'The server stayed at {x}. The invoice page holds real customer data, so it went from {b} to {y} and became high. The first job is still the server, but the invoice page can no longer wait.',
      'sonuc-canli-deneme': 'The server is first with {x}. The records on the invoice page are made up, so its score became {y}; the flaw is real but less urgent.',
      'sonuc-yalitik-gercek': 'The order changed. The server got {x} instead of {a}, the invoice page {y} instead of {b}. Someone looking at base scores would first work on a server that cannot be reached from the internet, while customer data stayed exposed.',
      'sonuc-yalitik-deneme': 'Both scores fell: server {x}, invoice {y}. The first job is still the server, but neither is urgent; they can go into the regular maintenance plan.',
    },
  },
} as const;
