import { QueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { FakeSlotGateClient } from '../testing/fake-slot-gate-client.ts';
import { memoryDevTicketStore } from '../testing/fixtures.ts';
import { App } from './app.tsx';
import { creditLine } from './credit.ts';
import { routes } from './routes.tsx';

function renderApp() {
  const client = new FakeSlotGateClient();
  client.staysPending();
  render(
    <App
      client={client}
      queryClient={new QueryClient()}
      ticketStore={memoryDevTicketStore('ticket-1')}
      router={createMemoryRouter(routes)}
    />,
  );
}

describe('App', () => {
  it('shows the source credit in the footer of the page', () => {
    renderApp();

    expect(screen.getByRole('contentinfo').textContent).toBe(creditLine);
  });

  it('opens on the list of sections', () => {
    renderApp();

    expect(screen.getByRole('heading', { name: 'Danh sách lớp học phần' })).toBeDefined();
  });
});
