import type { SlotGateClient } from '@slotgate/sdk';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { DevTicketProvider, type DevTicketStore } from '../app/dev-ticket.tsx';
import { SlotGateProvider } from '../app/slot-gate.tsx';
import { memoryDevTicketStore } from './fixtures.ts';

/** Renders one page with the providers it needs, a fresh query cache and no retries. */
export function renderPage(
  page: ReactElement,
  dependencies: { readonly client: SlotGateClient; readonly ticketStore?: DevTicketStore },
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <SlotGateProvider client={dependencies.client}>
        <DevTicketProvider store={dependencies.ticketStore ?? memoryDevTicketStore('ticket-1')}>
          {page}
        </DevTicketProvider>
      </SlotGateProvider>
    </QueryClientProvider>,
  );
}
