import { createSlotGateClient } from '@slotgate/sdk';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { App } from './app/app.tsx';
import { readConfig } from './app/config.ts';
import { createQueryClient } from './app/query-client.ts';
import { routes } from './app/routes.tsx';
import { createSchoolServer } from './app/school-server.ts';
import { ticketFrom } from './app/ticket.ts';
import { createTurnstile } from './app/turnstile.ts';
import './app/app.css';

const root = document.getElementById('root');
if (root === null) {
  throw new Error('index.html has no element with the id root');
}

const config = readConfig(import.meta.env);
const queryClient = createQueryClient();
// The server of the school shares the origin of the pages, through the Vite proxy in development.
const schoolServer = createSchoolServer(window.location.origin);
const captcha = config.turnstileSiteKey === undefined ? undefined : createTurnstile(config.turnstileSiteKey);
const client = createSlotGateClient({ baseUrl: config.slotGateUrl, getTicket: ticketFrom(queryClient, schoolServer) });

createRoot(root).render(
  <StrictMode>
    <App
      client={client}
      schoolServer={schoolServer}
      captcha={captcha}
      queryClient={queryClient}
      router={createBrowserRouter(routes)}
    />
  </StrictMode>,
);
