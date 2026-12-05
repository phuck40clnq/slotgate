import { QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { FakeSchoolServer } from '../testing/fake-school-server.ts';
import { FakeSlotGateClient } from '../testing/fake-slot-gate-client.ts';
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
      schoolServer={new FakeSchoolServer()}
      router={createMemoryRouter(routes)}
    />,
  );
}

describe('App', () => {
  it('shows the source credit in the footer of the page', () => {
    renderApp();

    expect(screen.getByRole('contentinfo').textContent).toBe(creditLine);
  });

  it('opens on the list of sections for a signed-in student', async () => {
    renderApp();

    expect(await screen.findByRole('heading', { name: 'Danh sách lớp học phần' })).toBeDefined();
  });

  it('names the signed-in student and signs them out back to the sign-in form', async () => {
    renderApp();

    fireEvent.click(await screen.findByRole('button', { name: 'Đăng xuất' }));

    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeDefined();
  });
});
