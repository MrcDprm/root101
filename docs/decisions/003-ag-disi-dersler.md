# 003: Ağ dışındaki derslerin yeri

Durum: onaylandı, 2026-12-10.

## Sorun

Sitedeki 55 konunun hepsi ağ dersinden. Kod bunu üç yerde sabit kabul ediyor:

- `src/lib/konu.ts` içinde her konunun `course` alanı yalnız `'ag'` olabilir.
- `src/pages/[konu].astro` sayfaları yalnız `course === 'ag'` olan konular için üretir.
- Metin dosyaları `icerik/ag/<ünite>/<konu>/` altında durur.

Sıradaki ünite, 14. ünite Güvenlik temelleri, ağ dışındaki ilk ünite. Ardından İşletim sistemine giriş, sonra sızma testi ve raporlama üniteleri gelecek. Bu konuların nerede duracağı ve koda nasıl tanıtılacağı şimdi belirlenmezse her ünite kendi yolunu bulur.

## Seçenekler

1. **Ders başına klasör, `course` alanı genişler.** `course` alanı `'ag' | 'isletim' | 'guvenlik' | 'sizma'` olur. Klasörler `icerik/isletim/`, `icerik/guvenlik/`, `icerik/sizma/` diye açılır. Sayfa üretimindeki ağ filtresi kalkar. Adresler bugünkü gibi kökte kalır: `/parola-saklama/`.
2. **Ders alanı kalkar, klasörler yalnız üniteye göre olur.** `icerik/14-guvenlik-temelleri/parola-saklama/` gibi. Bedeli: 55 konu klasörü taşınır, her `textPath` ve testlerdeki dosya yolları değişir; büyük ve hiçbir şeyi düzeltmeyen bir diff çıkar.
3. **Her şey `icerik/ag/` altında kalır.** En az değişiklik, ama klasör adı yanlış bilgi verir; işletim sistemi konusu ağ klasöründe durur.

## Seçilen yol ve nedeni

Birinci seçenek. Mevcut 55 konuya dokunmaz. Klasör adı konunun hangi derse ait olduğunu doğru söyler. Okulundaki ders sayfası zaten bu dört dersi ayırıyor.

Adlar ve sınırlar:

- `course` değerleri: `ag` 1-7. üniteler, `isletim` 8-13, `guvenlik` 14-20, yani güvenlik ve kriptografi, `sizma` 21-25.
- Klasör: `icerik/<course>/<ünite slug'ı>/<konu slug'ı>/`, örneğin `icerik/guvenlik/14-guvenlik-temelleri/parola-saklama/`.
- Bir test, her konunun `course` değerinin katalogdaki ünitesinin aralığına ve `textPath` klasörüne uyduğunu kontrol eder. Yanlış klasöre konan konu derlemeden önce yakalanır.
- Ünite içi sıra ve konu adları yine `icerik/katalog.ts`'ten gelir; bu kayıt onu değiştirmez.

Parola saklama konusunda hash hesapları tarayıcının kendi Web Crypto arayüzüyle yapılır: SHA-256 ve 600.000 turluk PBKDF2. Sahnedeki saklanan değerler gerçektir. bcrypt, scrypt ve Argon2 için kütüphane eklenmez; konu metni bunları önerilen yavaş hash'ler olarak adıyla anar. Saldırganın deneme hızları ölçülmez, tek güçlü bir ekran kartı için yaklaşık sabitlerdir ve sahnede kaba tahmin olarak anlatılır.

## Bedeli

- Konu tipi ve sayfa üretimi küçük bir değişiklik alır. Filtre kalkınca yanlışlıkla eklenen bir konu da sayfa olur; yukarıdaki test bunu sınırlar.
- Ağ dışındaki ilk konular izometrik ağ cihazları kullanmaz. Her biri kendi sahnesini getirir, bu da çizim kodunu artırır.
- bcrypt, scrypt ve Argon2 sahnede gösterilmez; yalnız adları geçer. Kırılma süreleri gerçek bir ölçüm değil, yaklaşık hızlardan hesaplanan aralıklardır. Kullanıcı bunu saldırgan parçasının açıklamasında okur.
