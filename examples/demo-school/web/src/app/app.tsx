import type { SlotGateClient } from '@slotgate/sdk';
import { type QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { DevTicketProvider, type DevTicketStore } from './dev-ticket.tsx';
import { SlotGateProvider } from './slot-gate.tsx';

/** What the pages run on, created once in `main.tsx` and replaced by fakes in tests. */
export interface AppDependencies {
  readonly client: SlotGateClient;
  readonly queryClient: QueryClient;
  readonly ticketStore: DevTicketStore;
  readonly router: ReturnType<typeof createBrowserRouter>;
}

export function App({ client, queryClient, ticketStore, router }: AppDependencies) {
  return (
    <QueryClientProvider client={queryClient}>
      <SlotGateProvider client={client}>
        <DevTicketProvider store={ticketStore}>
          <RouterProvider router={router} />
        </DevTicketProvider>
      </SlotGateProvider>
    </QueryClientProvider>
  );
}
