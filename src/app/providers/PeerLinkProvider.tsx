import { createContext, useContext, type ReactNode } from 'react';
import type { PeerLink } from '../../application/ports/PeerLink';

const PeerLinkContext = createContext<PeerLink | null>(null);

/** Makes the connection between two players' machines available to the two-player screen. */
export function PeerLinkProvider({ value, children }: { value: PeerLink; children: ReactNode }) {
  return <PeerLinkContext.Provider value={value}>{children}</PeerLinkContext.Provider>;
}

export function usePeerLink(): PeerLink {
  const value = useContext(PeerLinkContext);
  if (!value) throw new Error('usePeerLink must be used inside a PeerLinkProvider.');
  return value;
}
