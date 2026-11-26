import type { RouteObject } from 'react-router';
import { SectionListPage } from '../pages/sections/section-list-page.tsx';
import { RequireDevTicket } from './dev-ticket.tsx';
import { Layout } from './layout.tsx';

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      {
        index: true,
        element: (
          <RequireDevTicket>
            <SectionListPage />
          </RequireDevTicket>
        ),
      },
    ],
  },
];
