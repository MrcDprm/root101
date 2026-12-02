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
