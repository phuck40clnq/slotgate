import type { RouteObject } from 'react-router';
import { ProfilePage } from '../pages/profile/profile-page.tsx';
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
      {
        path: 'profile',
        element: (
          <RequireSignIn>
            <ProfilePage />
          </RequireSignIn>
        ),
      },
    ],
  },
];
