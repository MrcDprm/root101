import { createContext, useContext, type ReactNode } from 'react';
import type { Projection } from './iso.ts';

export const DEFAULT_PROJECTION: Projection = { scale: 24, originX: 270, originY: 40 };

const IsoContext = createContext<Projection>(DEFAULT_PROJECTION);

export function IsoProvider({ projection, children }: { projection: Projection; children: ReactNode }) {
  return <IsoContext.Provider value={projection}>{children}</IsoContext.Provider>;
}

export const useProjection = (): Projection => useContext(IsoContext);
