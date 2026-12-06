import type { RouteObject } from 'react-router';
import { RegistrationResultPage } from '../pages/registrations/registration-result-page.tsx';
import { SectionListPage } from '../pages/sections/section-list-page.tsx';
import { Layout } from './layout.tsx';
import { RequireSignIn } from './sign-in.tsx';

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      {
        index: true,
        element: (
          <RequireSignIn>
            <SectionListPage />
          </RequireSignIn>
        ),
      },
      {
        path: 'registrations',
        element: (
          <RequireSignIn>
            <RegistrationResultPage />
          </RequireSignIn>
        ),
      },
    ],
  },
];
