import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { memoryDevTicketStore } from '../testing/fixtures.ts';
import { DevTicketProvider, RequireDevTicket, sessionDevTicketStore, ticketFrom } from './dev-ticket.tsx';

function renderGuardedPage(store = memoryDevTicketStore()) {
  render(
    <DevTicketProvider store={store}>
      <RequireDevTicket>
        <p>Trang cần vé</p>
      </RequireDevTicket>
    </DevTicketProvider>,
  );
}

function pasteTicket(ticket: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'Vé thử' }), { target: { value: ticket } });
  fireEvent.click(screen.getByRole('button', { name: 'Dùng vé này' }));
}

describe('RequireDevTicket', () => {
  it('asks for a ticket before it shows the page', () => {
    renderGuardedPage();

    expect(screen.getByRole('heading', { name: 'Vé thử' })).toBeDefined();
    expect(screen.queryByText('Trang cần vé')).toBeNull();
  });

  it('shows the page once a pasted ticket is saved', () => {
    const store = memoryDevTicketStore();
    renderGuardedPage(store);

    pasteTicket('  ticket-2  ');

    expect(screen.getByText('Trang cần vé')).toBeDefined();
    expect(store.read()).toBe('ticket-2');
  });

  it('keeps asking when the pasted ticket holds only spaces', () => {
    renderGuardedPage();

    pasteTicket('   ');

    expect(screen.getByRole('heading', { name: 'Vé thử' })).toBeDefined();
  });

  it('shows the page at once when the tab already holds a ticket', () => {
    renderGuardedPage(memoryDevTicketStore('ticket-1'));

    expect(screen.getByText('Trang cần vé')).toBeDefined();
  });
});

describe('sessionDevTicketStore', () => {
  it('reads back the ticket it saved in the storage of the tab', () => {
    const store = sessionDevTicketStore(window.sessionStorage);

    store.save('ticket-3');

    expect(store.read()).toBe('ticket-3');
  });

  it('reads nothing once the ticket is forgotten', () => {
    const store = sessionDevTicketStore(window.sessionStorage);
    store.save('ticket-4');

    store.forget();

    expect(store.read()).toBeUndefined();
  });
});

describe('ticketFrom', () => {
  it('gives the SDK the stored ticket', async () => {
    const getTicket = ticketFrom(memoryDevTicketStore('ticket-5'));

    const ticket = await getTicket();

    expect(ticket).toBe('ticket-5');
  });

  it('rejects when no ticket is stored', async () => {
    const getTicket = ticketFrom(memoryDevTicketStore());

    const ticket = getTicket();

    await expect(ticket).rejects.toThrow('No development ticket is stored');
  });
});
