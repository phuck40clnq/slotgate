import { createSlotGateClient } from '@slotgate/sdk';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { App } from './app/app.tsx';
import { readConfig } from './app/config.ts';
import { sessionDevTicketStore, ticketFrom } from './app/dev-ticket.tsx';
import { createQueryClient } from './app/query-client.ts';
import { routes } from './app/routes.tsx';
import './app/app.css';

const root = document.getElementById('root');
if (root === null) {
  throw new Error('index.html has no element with the id root');
}

const config = readConfig(import.meta.env);
const ticketStore = sessionDevTicketStore(window.sessionStorage);
const client = createSlotGateClient({ baseUrl: config.slotGateUrl, getTicket: ticketFrom(ticketStore) });

createRoot(root).render(
  <StrictMode>
    <App
      client={client}
      queryClient={createQueryClient()}
      ticketStore={ticketStore}
      router={createBrowserRouter(routes)}
    />
  </StrictMode>,
);
