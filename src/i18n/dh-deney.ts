// Diffie-Hellman deneyinin metinleri. Adım anahtarları src/lib/dh.ts'teki aşamalardan gelir.
export const dhLabTexts = {
  tr: {
    and: 've',
    hint: 'Hesaba, mesajlara, bilgilere ya da kayda tıklayıp saldırganı ve doğrulamayı değiştir.',
    names: {},
    foot: {
      hazir: 'Gizli üsler hiç gönderilmez; ağdan yalnız sonuçlar geçer.',
      calisma: 'İki taraf aynı s değerini bulursa ortak anahtar kurulmuştur.',
    },
    controls: {
      levers: {
        saldirgan: { label: 'Saldırgan', options: { dinler: 'dinler', araya: 'araya girer' } },
        dogrulama: { label: 'Doğrulama', options: { yok: 'yok', imza: 'imza' } },
      },
      now: 'Ortak anahtar: {r}.',
      table: 'Ortak anahtarın durumu',
      cells: { gizli: 'gizli kaldı', elegecti: 'saldırganda', fark: 'saldırı fark edildi' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Anahtar değişimi',
      hazir: 'Açık değerler p = {p} ve g = {g}. Ali gizli a = {a}, Bora gizli b = {b} seçecek.',
      'hazir-dinler': 'Saldırgan ağı dinleyecek, mesajlara dokunmayacak.',
      'hazir-araya': 'Saldırgan ağın ortasında; mesajları tutup kendi değerini koyabilir.',
      'hazir-yok': 'Değerler imzasız gönderilecek.',
      'hazir-imza': 'Her değer gönderenin uzun süreli anahtarıyla imzalanacak.',
      'sonuc-gizli': 'Ali {B} üzeri {a}, Bora {A} üzeri {b} hesapladı ve ikisi de {s} buldu. Saldırgan A = {A} ve B = {B} değerlerini gördü, ama a ya da b olmadan {s} sonucuna ulaşamaz.',
      'sonuc-kucuk': 'p = {p} çok küçük; saldırgan {n} üssün hepsini deneyip a\'yı bulabilirdi. Gerçekte p 2048 bittir ya da eliptik eğri kullanılır.',
      'sonuc-elegecti': 'Ali saldırganla {s1}, Bora saldırganla {s2} anahtarını paylaştı. Saldırgan her mesajı çözüp yeniden şifreleyerek aradan geçirebilir; iki taraf da fark etmez.',
      'sonuc-fark': 'Bora gelen değerin imzasını Ali\'nin açık anahtarıyla denetledi; imza tutmadı ve bağlantıyı kesti. İmza Diffie-Hellman\'ı ortadaki adama karşı korur; TLS de böyle yapar.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the computation, the messages, the knowledge rows or the log to change the attacker and the check.',
    names: {},
    foot: {
      hazir: 'The secret exponents are never sent; only results cross.',
      calisma: 'If both sides find the same s, the shared key is set up.',
    },
    controls: {
      levers: {
        saldirgan: { label: 'Attacker', options: { dinler: 'listens', araya: 'steps in' } },
        dogrulama: { label: 'Check', options: { yok: 'none', imza: 'signature' } },
      },
      now: 'Shared key: {r}.',
      table: 'State of the shared key',
      cells: { gizli: 'stayed secret', elegecti: 'with the attacker', fark: 'attack detected' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Key exchange',
      hazir: 'The public values are p = {p} and g = {g}. Ali will choose the secret a = {a}, Bora the secret b = {b}.',
      'hazir-dinler': 'The attacker will listen to the network without touching the messages.',
      'hazir-araya': 'The attacker sits in the middle of the network; they can catch messages and put in their own value.',
      'hazir-yok': 'The values will be sent unsigned.',
      'hazir-imza': 'Each value will be signed with the sender\'s long-term key.',
      'sonuc-gizli': 'Ali computed {B} to the {a}, Bora computed {A} to the {b}, and both found {s}. The attacker saw A = {A} and B = {B}, but without a or b cannot reach {s}.',
      'sonuc-kucuk': 'p = {p} is very small; the attacker could try all {n} exponents and find a. In practice p has 2048 bits, or an elliptic curve is used.',
      'sonuc-elegecti': 'Ali shared the key {s1} with the attacker, Bora shared {s2} with the attacker. The attacker can decrypt every message and re-encrypt it on its way; neither side notices.',
      'sonuc-fark': 'Bora checked the signature of the received value with Ali\'s public key; it did not match and Bora dropped the connection. Signatures protect Diffie-Hellman from a man in the middle; TLS works this way.',
    },
  },
} as const;
