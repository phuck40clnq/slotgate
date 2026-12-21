import type { SlotGateClient } from '@slotgate/sdk';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { createMemoryRouter, type InitialEntry } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { type Captcha, CaptchaProvider } from '../app/captcha.tsx';
import { routes } from '../app/routes.tsx';
import type { SchoolServer } from '../app/school-server.ts';
import { SchoolServerProvider } from '../app/sign-in.tsx';
import { SlotGateProvider } from '../app/slot-gate.tsx';
import { FakeSchoolServer } from './fake-school-server.ts';

interface PageDependencies {
  readonly client: SlotGateClient;
  /** A server with a signed-in student unless a test passes its own. */
  readonly schoolServer?: SchoolServer;
  /** Off unless a test passes one. */
  readonly captcha?: Captcha;
}

/** Renders one page alone, with the providers it needs, a fresh query cache, and retries only where a call asks. */
export function renderPage(page: ReactElement, dependencies: PageDependencies) {
  return renderRouter(createMemoryRouter([{ path: '*', element: page }]), dependencies);
}

/** Renders the routes of the app at `entry`, so that a test can follow one page to the next. */
export function renderRoutes(entry: InitialEntry, dependencies: PageDependencies) {
  return renderRouter(createMemoryRouter(routes, { initialEntries: [entry] }), dependencies);
}

function renderRouter(router: ReturnType<typeof createMemoryRouter>, dependencies: PageDependencies) {
  // A write that retries by itself, such as a hold, retries at once, so that a test does not wait for its backoff.
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false, retryDelay: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <SlotGateProvider client={dependencies.client}>
        <SchoolServerProvider server={dependencies.schoolServer ?? new FakeSchoolServer()}>
          <CaptchaProvider captcha={dependencies.captcha}>
            <RouterProvider router={router} />
          </CaptchaProvider>
        </SchoolServerProvider>
      </SlotGateProvider>
    </QueryClientProvider>,
  );
}
