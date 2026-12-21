import { randomBytes } from 'node:crypto';
import { seededAccounts } from './accounts.ts';
import { buildApp } from './app.ts';
import { createCaptchaVerifier } from './captcha.ts';
import { seededCatalog } from './catalog.ts';
import { readConfig } from './config.ts';
import { createSessionStore } from './sessions.ts';
import { createTicketIssuer } from './tickets.ts';

// A student waits for the ticket, so Slot Gate gets this long to answer before the page offers to try again.
const ticketTimeoutMs = 10_000;
// Past this, a sign-in goes on without the captcha, so a slow Cloudflare holds a student up for this long at most.
const captchaTimeoutMs = 5_000;
const siteverifyUrl = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const config = readConfig(process.env);
const { turnstileSecretKey } = config;
const app = await buildApp({
  accounts: seededAccounts,
  catalog: seededCatalog,
  // 32 random bytes make a session ID that nobody can guess, so the cookie needs no signature.
  sessions: createSessionStore({ now: Date.now, newId: () => randomBytes(32).toString('base64url') }),
  issueTicket: createTicketIssuer({
    slotGateUrl: config.slotGateUrl,
    apiKey: config.slotGateApiKey,
    timeoutMs: ticketTimeoutMs,
  }),
  verifyCaptcha:
    turnstileSecretKey === undefined
      ? undefined
      : createCaptchaVerifier({ siteverifyUrl, secretKey: turnstileSecretKey, timeoutMs: captchaTimeoutMs }),
  secureCookie: config.secureCookie,
  logger: true,
});
await app.listen({ host: config.host, port: config.port });
