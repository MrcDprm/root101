import type { TextPart } from '../deney.ts';

// Karar kaydı 002: hesaplanan konularda sahnedeki bir parçaya tıklayınca yapılabilecek değişiklikler.
// Her değişiklik yeni bir girdidir; Kendin dene kutusuna yazılır ve konu o girdiyle yeniden hesaplanır.
// focus, oynatıcının yeni girdide oynamaya başlayacağı adımın kimliğidir.
export interface InputEdit {
  readonly label: TextPart;
  readonly input: string;
  readonly focus?: string;
}

// Bit ızgarasında tıklanan hücre: satırın anahtarı ve satırdaki sırası, 0'dan başlayarak. Metin olarak veri:3 gibi yazılır.
export interface BitPart {
  readonly row: string;
  readonly index: number;
}

export const bitPart = (row: string, index: number): string => `${row}:${index}`;

export function parseBitPart(part: string): BitPart | null {
  const m = /^([a-z0-9-]+):(\d{1,3})$/.exec(part);
  return m ? { row: m[1] ?? '', index: Number(m[2]) } : null;
}

export const otherBit = (b: string): string => (b === '1' ? '0' : '1');

export const flipBit = (bits: string, index: number): string => bits.slice(0, index) + otherBit(bits[index] ?? '0') + bits.slice(index + 1);

// Odak adımı: kimliği focus olan ya da focus- ile başlayan ilk adım, örneğin xor odağı xor-1 adımını bulur.
// Bulunamazsa ya da odak verilmemişse konu baştan oynar.
export function focusStep(stepIds: readonly string[], focus: string | undefined): number {
  if (!focus) return 0;
  const at = stepIds.findIndex((id) => id === focus || id.startsWith(`${focus}-`));
  return at < 0 ? 0 : at;
}

// Metin girdili başlık konularında verinin boyunu değiştiren iki seçenek: sona bir nokta eklemek ve son karakteri
// silmek. Türkçe harf UTF-8'de 2 bayt tuttuğu için düğme bayt değil karakter der. Geçersiz girdi veren seçenek önerilmez.
// Son karakter ekranda görünen karakterdir: ten rengi ya da bayrak gibi birkaç kod noktasından oluşan emoji tek seferde
// silinir. Girdi kutusu girdiyi trim ederek kaydettiği için sonda kalan boşluk da burada atılır; önerilen girdi kutuya
// yazılanla aynı olur.
export function lengthEdits(text: string, valid: (next: string) => boolean, focus: string): InputEdit[] {
  const graphemes = Array.from(new Intl.Segmenter().segment(text), (s) => s.segment);
  const options: InputEdit[] = [
    { label: { key: 'noktaEkle', vars: {} }, input: `${text}.`, focus },
    { label: { key: 'sonSil', vars: {} }, input: graphemes.slice(0, -1).join('').trimEnd(), focus },
  ];
  return options.filter((e) => valid(e.input));
}
