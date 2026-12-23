import type { SiteLang } from '../yol.ts';

// Hesabın ürettiği yazılar dilden bağımsız kalır: binlik ayırıcısı dile göre değişen sayı {#65534} biçiminde, çevrilecek
// sözcük de adıyla yazılır. İkisi ekrana basılırken sayfanın diline göre açılır.
const WORDS: Readonly<Record<SiteLang, Readonly<Record<string, string>>>> = { tr: { sendrom: 'sendrom' }, en: { sendrom: 'syndrome' } };

export const grouped = (n: number) => `{#${n}}`;
export const calcText = (text: string, lang: SiteLang) =>
  text
    .replace(/\{#(\d+)\}/g, (_, n: string) => Number(n).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US'))
    .replace(/\{(\w+)\}/g, (m, k: string) => WORDS[lang][k] ?? m);
