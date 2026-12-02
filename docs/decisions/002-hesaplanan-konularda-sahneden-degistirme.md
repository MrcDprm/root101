# 002: Hesaplanan konularda sahneden değiştirme

Durum: onaylandı, 2026-12-02.

## Sorun

Masa ve sıra şeması konularında kullanıcı sahnedeki bir parçaya tıklayıp onu değiştirebiliyor. Hesaplanan 16 konuda ise tek yol sayfadaki Kendin dene kutusuna yeni bir girdi yazmak: CRC, Hamming, eşlik ve checksum, bit doldurma, hat kodlama, Ethernet, IPv4, IPv6 adresi ve başlığı, CIDR, alt ağlar, yönlendirme tablosu, parçalama, Dijkstra, distance vector ve tıkanıklık kontrolü. Kullanıcı girdinin biçimini bilmek zorunda, sahnedeki bir bite ya da bağlantıya dokunarak ne olacağını göremiyor.

## Seçenekler

1. **Sahnedeki parça girdiyi düzenler.** Her üretecin yanına saf bir fonksiyon eklenir: tıklanan parça ve şu anki girdi verilince yapılabilecek değişiklikleri ve her birinin yeni girdisini döner. Örneğin CRC'de bir bite tıklayınca Bu biti çevir, Dijkstra'da bir bağlantıya tıklayınca maliyeti 1 artır, azalt ya da bağlantıyı kopar. Seçilen değişiklik Kendin dene kutusuna yazılır ve konu yeniden hesaplanır. Girdi kutusu tek doğruluk kaynağı olarak kalır.
2. **Masadaki gibi dallanma.** Değişiklik o adımın durumundan devam eden yeni adımlar üretir. Bedeli: hesaplanan konular girdiden baştan sona belirlenir, ara durumdan devam etmenin bir faydası yok; her üretece ikinci bir yol yazmak gerekir.
3. **Sahnenin yanında hazır senaryo düğmeleri.** Örneğin Bir bit bozulsun, Bağlantı kopsun. Bedeli: kullanıcı hangi bitin ya da bağlantının değiştiğini kendisi seçemez; electronics-101'deki parçaya dokunma hissi yok.

## Seçilen yol ve nedeni

Birinci seçenek. Hesaplanan konularda bütün adımlar zaten girdiden üretiliyor; değişikliği girdiye yazmak, yeni hiçbir durum modeli eklemeden her şeyi tutarlı tutar. Kullanıcı kutuda girdinin nasıl değiştiğini de görür, yani girdi biçimini tıklayarak öğrenir. Oynatıcı yeni girdiyle değişikliğin ilgili olduğu ilk adımdan oynar, baştan başlamaz.

Adlar:

- Üreteç başına `edits(input, part)` fonksiyonu, `src/lib/hesap/<üreteç>.ts` içinde; dönüş tipi `{ label: TextPart; input: string; focus?: string }[]`. focus, oynatıcının yeni girdide oynamaya başlayacağı adımın kimliğidir.
- Kayıt defterindeki her üreteç kaydına isteğe bağlı `edits` alanı eklenir.
- Sahnede tıklanabilen parçaların kimlikleri bugünkü gibi kalır: bit ızgarasında hücreler, grafikte düğümler ve bağlantılar.

İlk parçada bit ızgaralı konular yapılır: CRC, Hamming, eşlik ve checksum, bit doldurma. Sonra grafik konuları, Dijkstra ve distance vector; sonra adres hesapları ve geri kalanlar.

## Bedeli

- 16 üretecin her birine ayrı bir edits fonksiyonu ve metinleri.
- Her değişikliğin geçerli bir girdi ürettiği, girdi doğrulamasından geçtiği ve adımların hatasız üretildiği test edilir; bunun için her konuya bir değişiklik tablosu testi eklenir.
- Bazı konuların girdi biçimi genişler. Örneğin CRC'de iletimde bozulan bitin konumu girdiye eklenmezse bite tıklayıp bozma yapılamaz. Bu genişlemeler geriye uyumlu olur: eski girdiler aynen çalışır.
