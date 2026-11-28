# @root101/cekirdek

[English](README.md) | Türkçe

Adım adım animasyonla ders anlatan iki açık kaynak sitenin, Root 101 ve Minima 101'in ortak çekirdeği. Mantığı taşır, hiçbir şey çizmez: çizimleri, renkleri ve yazı tiplerini her site kendisi getirir.

## İçinde ne var

- **Adım motoru:** bir ders, adımlardan oluşan bir zaman çizelgesidir. Her adım sahnenin durumunu değiştirir ve her adımın sonundaki durum bir kez hesaplanır. Geri gitmek ya da bir adıma atlamak tek bir dizi erişimidir.
- **Geçişler:** iki adım arasında sayılar yumuşakça değişir, diğer değerler geçişin ortasında değişir, sahneye giren ve çıkan varlıklar belirip solar.
- **Oynatıcı mantığı:** oynat, durdur, sonraki, önceki, adıma atla ve klavye kısayolları, saf bir reducer olarak. Hareketi azaltma ayarı açıksa adımlar animasyonsuz değişir.
- **Çakışma hesabı:** ekrandaki şekiller dış bükey parçalar olarak verilir, ayırıcı eksen testiyle üst üste binen her çift ve görüntü alanından taşan her şekil listelenir. Siteler bunu testlerinde kullanır, böylece hiçbir etiket, çizgi ya da paket bir başkasını örtmez.
- **Soru mantığı:** çoktan seçmeli sorular ve adımları tek tek açılan çözümlü soru.
- **Eksik çeviri kontrolü:** bir dersin başka dildeki metin dosyasını ana dildekiyle karşılaştırır, eksik anahtarları, liste uzunluğu farklarını ve değişmiş sayıları listeler.
- **React kancaları:** `@root101/cekirdek/react` hepsini bileşenlere bağlar.

## Kurulum

```sh
npm install @root101/cekirdek
```

React yalnızca kancalar için gerekir.

## Kullanım

Örnekler İngilizce README'de: [README.md](README.md#usage).

## Lisans

MIT
