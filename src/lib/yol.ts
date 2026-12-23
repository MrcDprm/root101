// Sayfa adresleri. Türkçe sayfalar kökte, İngilizceler /en/ altındadır; konu adı iki dilde de aynıdır, bu yüzden dil
// değiştirmek yalnız baştaki parçayı ekler ya da kaldırır.
export const SITE_LANGS = ['tr', 'en'] as const;
export type SiteLang = (typeof SITE_LANGS)[number];
export const otherLang = (lang: SiteLang): SiteLang => (lang === 'tr' ? 'en' : 'tr');
// path dilden bağımsızdır, / ile başlar ve biter: /arp/
export const pathIn = (lang: SiteLang, path: string) => (lang === 'en' ? `/en${path}` : path);
