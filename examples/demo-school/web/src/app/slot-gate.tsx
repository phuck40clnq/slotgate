import type { SlotGateClient } from '@slotgate/sdk';
import { createContext, type ReactNode, useContext } from 'react';

const SlotGateContext = createContext<SlotGateClient | undefined>(undefined);

/** Gives every page the one SDK client, so a test can give a fake instead (TS-25). */
export function SlotGateProvider({
  client,
  children,
}: {
  readonly client: SlotGateClient;
  readonly children: ReactNode;
}) {
  return <SlotGateContext value={client}>{children}</SlotGateContext>;
}

export function useSlotGate(): SlotGateClient {
  const client = useContext(SlotGateContext);
  if (client === undefined) {
    throw new Error('useSlotGate is called outside a SlotGateProvider');
  }
  return client;
}
