import type { SlotGateClient } from '@slotgate/sdk';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import type { SchoolServer } from '../app/school-server.ts';
import { SchoolServerProvider } from '../app/sign-in.tsx';
import { SlotGateProvider } from '../app/slot-gate.tsx';
import { FakeSchoolServer } from './fake-school-server.ts';

/** Renders one page with the providers it needs, a fresh query cache, no retries and a signed-in student. */
export function renderPage(
  page: ReactElement,
  dependencies: { readonly client: SlotGateClient; readonly schoolServer?: SchoolServer },
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <SlotGateProvider client={dependencies.client}>
        <SchoolServerProvider server={dependencies.schoolServer ?? new FakeSchoolServer()}>{page}</SchoolServerProvider>
      </SlotGateProvider>
    </QueryClientProvider>,
  );
}
