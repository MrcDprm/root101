// AES deneyinin metinleri. Adım anahtarları src/lib/aes.ts'teki aşamalardan gelir.
export const aesLabTexts = {
  tr: {
    and: 've',
    hint: 'Katmana, tur tablosuna, duruma ya da kayda tıklayıp tur sayısını ve atlanan katmanı değiştir.',
    names: {},
    foot: {
      hazir: 'İki düz metin yalnız ilk baytın son bitinde farklı.',
      calisma: 'Kırmızı çerçeveli baytlar iki metnin durumunda farklı olanlar.',
    },
    controls: {
      levers: {
        tur: { label: 'Tur', options: { '1': '1', '2': '2', '3': '3' } },
        katman: { label: 'Katmanlar', options: { tam: 'hepsi', kaydirmasiz: 'ShiftRows yok', karistirmasiz: 'MixColumns yok' } },
      },
      now: 'Farklı bayt: {r}.',
      table: 'Farklı bayt',
      cells: { fark: '{d}/16' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Turlar',
      hazir: 'FIPS-197 örneğinin düz metni ve bir biti çevrilmiş kopyası aynı anahtarla şifrelenecek; {n} tur sonunda kaç baytın farklı olduğuna bakılacak.',
      'hazir-tam': 'Dört katmanın hepsi çalışıyor: SubBytes, ShiftRows, MixColumns ve AddRoundKey.',
      'hazir-kaydirmasiz': 'ShiftRows atlanacak; satırlar kaydırılmayacak.',
      'hazir-karistirmasiz': 'MixColumns atlanacak; sütunlar karıştırılmayacak.',
      sonuc: '{n} turdan sonra {d} bayt farklı.',
      'sonuc-tek': '{n} turdan sonra yalnız 1 bayt farklı.',
      'sonuc-tam': 'MixColumns bir bayttaki farkı sütunun dört baytına, ShiftRows da bu dört baytı dört ayrı sütuna taşıdı. Fark {d} bayta yayıldı.',
      'sonuc-tam-bir': 'MixColumns bir bayttaki farkı sütunun dört baytına yaydı; tek turda fark henüz o sütunda, {d} baytta.',
      'sonuc-kaydirmasiz': 'MixColumns farkı sütunun içinde yaydı, ama satırlar kaymadığı için fark o sütundan çıkamadı ve {d} baytta kaldı.',
      'sonuc-karistirmasiz': 'SubBytes ve ShiftRows baytları tek tek işler; karıştırma olmayınca fark {d} baytta kaldı. Saldırgan her baytı ayrı çözebilirdi.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the layer, the round table, the state or the log to change the rounds and the skipped layer.',
    names: {},
    foot: {
      hazir: 'The two plaintexts differ only in the last bit of byte one.',
      calisma: 'Bytes framed in red differ between the two states.',
    },
    controls: {
      levers: {
        tur: { label: 'Rounds', options: { '1': '1', '2': '2', '3': '3' } },
        katman: { label: 'Layers', options: { tam: 'all', kaydirmasiz: 'no ShiftRows', karistirmasiz: 'no MixColumns' } },
      },
      now: 'Different bytes: {r}.',
      table: 'Different bytes',
      cells: { fark: '{d}/16' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Rounds',
      hazir: 'The plaintext of the FIPS-197 example and a copy with one bit flipped will be encrypted with the same key; after {n} rounds we count how many bytes differ.',
      'hazir-tam': 'All four layers run: SubBytes, ShiftRows, MixColumns and AddRoundKey.',
      'hazir-kaydirmasiz': 'ShiftRows will be skipped; the rows will not shift.',
      'hazir-karistirmasiz': 'MixColumns will be skipped; the columns will not be mixed.',
      sonuc: 'After round {n}, {d} bytes differ.',
      'sonuc-tek': 'After round {n}, only one byte differs.',
      'sonuc-tam': 'MixColumns spread the difference in one byte to the four bytes of its column, and ShiftRows moved those four bytes into four columns. The difference reached {d} bytes.',
      'sonuc-tam-bir': 'MixColumns spread the difference in one byte to the four bytes of its column; after one round it is still in that column, {d} bytes.',
      'sonuc-kaydirmasiz': 'MixColumns spread the difference inside the column, but with no row shift it could not leave that column and stayed in {d} bytes.',
      'sonuc-karistirmasiz': 'SubBytes and ShiftRows handle bytes one by one; with no mixing the difference stayed in one byte. An attacker could solve each byte alone.',
    },
  },
} as const;
