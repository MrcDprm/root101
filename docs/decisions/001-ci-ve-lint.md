# 001: CI ve lint

Durum: onaylandı, 2026-12-02.

## Sorun

Root 101'de testler, tip kontrolü ve e2e testleri yalnızca bu bilgisayarda çalışıyor. main'e merge edilen her değişiklik doğrudan canlı siteye çıkıyor, ama GitHub merge'den önce hiçbir şeyi kontrol etmiyor. Bir de lint aracı yok: kullanılmayan değişkenler, unutulan await ya da React kancalarının yanlış kullanımı gibi hatalar ancak testlere takılırsa görülüyor. Yeni çalışma kuralına göre main korunacak ve test, tip ve lint kontrolleri geçmeden merge yapılamayacak.

## Seçenekler

1. **ESLint ile typescript-eslint, eslint-plugin-astro ve eslint-plugin-react-hooks.** Sektörde en yaygın araç; kurallar ve hata mesajları iyi belgelenmiş, iş ilanlarında ve projelerde en çok karşılaşılan. Bedeli: altı yedi geliştirme bağımlılığı ve bir yapılandırma dosyası; tip bilgisi kullanan kurallar biraz yavaş.
2. **Biome.** Tek bağımlılık, çok hızlı, biçimlendirmeyi de yapıyor. Bedeli: Astro dosyalarında yalnızca kısmi destek var, React kancaları kuralları daha sınırlı; sektörde ESLint kadar yaygın değil.
3. **Yalnızca tsc ve astro check, lint yok.** Ek bağımlılık yok. Bedeli: tip hatası olmayan ama yanlış olan kodu yakalamaz; kuraldaki lint şartını karşılamaz.

CI için tek seçenek düşünüldü: GitHub Actions. Repo public olduğu için ücretsiz; Vercel önizlemesiyle aynı PR sayfasında görünüyor.

## Seçilen yol ve nedeni

ESLint, birinci seçenek. Astro, TypeScript ve React kancalarının üçünü de tam destekleyen tek araç bu; mülakatta da en kolay anlatılanı. Başlangıçta önerilen kural setleri açılır, projede bugün çıkan uyarılar ayrı bir commit'te düzeltilir; kural kapatmak gerekirse nedeni yapılandırma dosyasına yazılır.

GitHub Actions iş akışı `.github/workflows/ci.yml`, her PR'da ve main'e her push'ta üç iş çalıştırır:

- **kontrol:** `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`.
- **e2e:** Playwright yalnızca Chromium ile kurulur, `npm run test:e2e` çalışır; başarısız olursa ekran görüntüleri ve rapor iş çıktısı olarak saklanır.
- Node sürümü `.nvmrc` dosyasından okunur, npm önbelleği açıktır.

İş akışı ilk kez geçince main için dal koruması komutları verilir: PR zorunlu, kontrol ve e2e işleri geçmeden merge yok, force push ve dal silme yok. Tek geliştirici olduğum için onay sayısı sıfır tutulur, yoksa kendi PR'ımı hiç merge edemem.

## Bedeli

- Her PR'da yaklaşık 4 ile 6 dakikalık bir bekleme; e2e işi en uzunu.
- Yeni geliştirme bağımlılıkları; bunlar da yayından önceki bağımlılık kontrolüne girer.
- İlk kurulumda mevcut koddaki lint uyarılarının düzeltilmesi ayrı bir iş.
- Vercel önizlemesi CI'dan bağımsız kalır; CI kırmızıyken önizleme yine oluşur ama merge yapılamaz.
