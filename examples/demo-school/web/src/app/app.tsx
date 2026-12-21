import type { SlotGateClient } from '@slotgate/sdk';
import { type QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { type Captcha, CaptchaProvider } from './captcha.tsx';
import type { SchoolServer } from './school-server.ts';
import { SchoolServerProvider } from './sign-in.tsx';
import { SlotGateProvider } from './slot-gate.tsx';

/** What the pages run on, created once in `main.tsx` and replaced by fakes in tests. */
export interface AppDependencies {
  readonly client: SlotGateClient;
  readonly schoolServer: SchoolServer;
  /** The captcha of the sign-in form; without it the captcha is off. */
  readonly captcha?: Captcha | undefined;
  readonly queryClient: QueryClient;
  readonly router: ReturnType<typeof createBrowserRouter>;
}

export function App({ client, schoolServer, captcha, queryClient, router }: AppDependencies) {
  return (
    <QueryClientProvider client={queryClient}>
      <SlotGateProvider client={client}>
        <SchoolServerProvider server={schoolServer}>
          <CaptchaProvider captcha={captcha}>
            <RouterProvider router={router} />
          </CaptchaProvider>
        </SchoolServerProvider>
      </SlotGateProvider>
    </QueryClientProvider>
  );
}
