// Sahnedeki bir varlığın tek bir özelliğinin alabileceği değerler.
export type Value = number | string | boolean;

// Bir varlığın, örneğin bir paketin ya da LED'in, o anki özellikleri.
export type EntityState = Readonly<Record<string, Value>>;

// Sahnenin tamamı: varlık kimliğinden varlık durumuna.
export type SceneState = Readonly<Record<string, EntityState>>;

// Bir adımın önceki duruma göre değiştirdikleri.
// Varlığa null verilirse varlık sahneden çıkar.
export type StatePatch = Readonly<Record<string, Readonly<Record<string, Value>> | null>>;

export interface Step {
  readonly id: string;
  readonly patch?: StatePatch;
  // Bu adıma geçişin süresi, milisaniye.
  readonly duration?: number;
}

export interface Timeline {
  readonly initial: SceneState;
  readonly steps: readonly Step[];
}
