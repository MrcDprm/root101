// VPN ve IPsec deneyinin metinleri. Adım anahtarları src/lib/ipsec.ts'teki aşamalardan gelir.
export const ipsecLabTexts = {
  tr: {
    and: 've',
    hint: 'İşleme, kapsam tablosuna, pakete ya da kayda tıklayıp protokolü ve kipi değiştir.',
    names: {},
    foot: {
      hazir: 'Paket interneti geçecek; yolda bir gözlemci var.',
      calisma: 'AH yalnız değişikliği yakalar; içeriği gizleyen ESP\'dir.',
    },
    controls: {
      levers: {
        protokol: { label: 'Protokol', options: { ah: 'AH', esp: 'ESP' } },
        kip: { label: 'Kip', options: { tasima: 'taşıma', tunel: 'tünel' } },
      },
      now: 'Gözlemcinin okuduğu: {r}.',
      table: 'Gözlemcinin okuduğu',
      cells: { hepsi: 'her şey', uclar: 'uç adresleri', gecitler: 'geçit adresleri' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Paketin yolu',
      hazir: 'Bir ofisteki bilgisayar, öbür ofisteki dosya sunucusundan {v} dosyasını istiyor. İki taraf önceden bir güvenlik ilişkisi kurmuş, yani ortak anahtarlarda ve SPI numarasında anlaşmış.',
      'hazir-ah': 'Protokol AH: paketi şifrelemez, yalnız bir ICV ile değişmediğini kanıtlar.',
      'hazir-esp': 'Protokol ESP: yükü şifreler ve bir ICV ile korur.',
      'hazir-tasima': 'Taşıma kipi: iki uç {a} ve {b} kendi adresleriyle doğrudan konuşur.',
      'hazir-tunel': 'Tünel kipi: iki ofisin geçitleri {g} ve {h}, içteki paketi bütünüyle yeni bir IP başlığına koyar.',
      'sonuc-ah-tasima': 'AH paketi şifrelemedi; gözlemci uç adreslerini, 445 portunu ve {v} adını okudu. ICV {i} değişikliği yakalardı ama hiçbir şeyi gizlemedi.',
      'sonuc-ah-tunel': 'Tünel iç paketi sardı, ama AH şifrelemediği için gözlemci iç adresleri de, {v} adını da okudu.',
      'sonuc-esp-tasima': 'ESP yükü şifreledi; gözlemci portu ve dosya adını göremedi, yalnız {c} ile başlayan baytlar gördü. IP başlığı açık kaldı, kimin kiminle konuştuğu görünüyor.',
      'sonuc-esp-tunel': 'ESP iç paketi bütünüyle şifreledi; gözlemci yalnız iki geçidin adresini, {g} ve {h}, gördü. İki ofis arası VPN böyle çalışır.',
      'sonuc-nat-bozar': 'AH dış adresi de kapsadığı için yoldaki bir NAT adresi değiştirince ICV tutmaz; AH ve NAT birlikte çalışmaz.',
      'sonuc-nat-gecer': 'ESP\'nin ICV\'si dış adresi kapsamadığı için NAT\'tan geçebilir; bunun için paket UDP 4500 içine konur.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the processing, the coverage table, the packet or the log to change the protocol and the mode.',
    names: {},
    foot: {
      hazir: 'The packet crosses the internet; an observer is on the path.',
      calisma: 'AH only catches changes; ESP is what hides the content.',
    },
    controls: {
      levers: {
        protokol: { label: 'Protocol', options: { ah: 'AH', esp: 'ESP' } },
        kip: { label: 'Mode', options: { tasima: 'transport', tunel: 'tunnel' } },
      },
      now: 'Read by the observer: {r}.',
      table: 'What the observer reads',
      cells: { hepsi: 'everything', uclar: 'end addresses', gecitler: 'gateway addresses' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Path of the packet',
      hazir: 'A computer in one office asks the file server in the other office for {v}. The two sides have already set up a security association, that is, agreed on shared keys and an SPI number.',
      'hazir-ah': 'The protocol is AH: it does not encrypt the packet, it only proves with an ICV that it was not changed.',
      'hazir-esp': 'The protocol is ESP: it encrypts the payload and protects it with an ICV.',
      'hazir-tasima': 'Transport mode: the two ends {a} and {b} talk directly with their own addresses.',
      'hazir-tunel': 'Tunnel mode: the gateways of the two offices, {g} and {h}, put the inner packet as a whole in a new IP header.',
      'sonuc-ah-tasima': 'AH did not encrypt the packet; the observer read the end addresses, port 445 and the name {v}. ICV {i} would catch a change, but it hid nothing.',
      'sonuc-ah-tunel': 'The tunnel wrapped the inner packet, but since AH does not encrypt, the observer read the inner addresses and the name {v} too.',
      'sonuc-esp-tasima': 'ESP encrypted the payload; the observer could not see the port or the file name, only bytes starting with {c}. The IP header stayed in the clear, so who talks to whom is visible.',
      'sonuc-esp-tunel': 'ESP encrypted the inner packet as a whole; the observer saw only the two gateway addresses, {g} and {h}. This is how a VPN between two offices works.',
      'sonuc-nat-bozar': 'Since AH also covers the outer address, the ICV fails once a NAT on the path changes the address; AH and NAT do not work together.',
      'sonuc-nat-gecer': 'The ESP ICV does not cover the outer address, so it can pass through NAT; for this the packet is put inside UDP 4500.',
    },
  },
} as const;
