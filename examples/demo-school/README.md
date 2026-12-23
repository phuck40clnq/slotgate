# Trường Demo

A fictional school that plays a customer of Slot Gate: its server signs its students in, and its pages call Slot Gate through the SDK, as a real school's would. For anyone who demonstrates Slot Gate.

## Why it exists

ADR-0009 decides that schools build their own pages on the SDK, and the demo school shows that flow with pages of its own. Its name, logo and colours belong to Slot Gate.

Its pages follow the course registration flow of Vietnam National University, Hanoi (VNU), at `dangkyhoc.vnu.edu.vn`, rebuilt from nothing. Not an official page and not affiliated with VNU. All data is generated.

## API and events

The server answers the pages of the school only, never Slot Gate. Every error body holds a `code` and a `message`.

| Route | Purpose |
|---|---|
| `POST /api/session` | Signs a seeded student in with a username, a password and a captcha token, and sets the session cookie |
| `GET /api/session` | Names the signed-in student, or answers `401` |
| `DELETE /api/session` | Signs the student out |
| `POST /api/tickets` | Hands the SDK a student ticket for the signed-in student, with the time it expires |
| `GET /api/catalog` | The generated data of `server/src/catalog.ts`: each section by its Slot Gate code, the credits allowed and the time zone |
| `GET /health` | Answers `200` with `{"status":"ok"}`, and `HEAD /health` answers `200`, without a session, for a host or an uptime monitor |

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `VITE_SLOTGATE_URL` | `http://localhost:8080` | The gateway that the pages call directly, across origins |
| `SCHOOL_SERVER_URL` | None | The server that the pages reach through `/api` on Cloudflare Pages |
| `HOST` | `127.0.0.1` | Where the server listens |
| `PORT` | `3001` | The port of the server |
| `COOKIE_SECURE` | `false` | `true` marks the session cookie `Secure` |
| `SLOTGATE_URL` | `http://localhost:8080` | The gateway that the server asks for student tickets |
| `SLOTGATE_API_KEY` | None | The API key of the school at Slot Gate, a secret that only the server holds |
| `VITE_TURNSTILE_SITE_KEY` | None | The site key of the captcha, which is public |
| `TURNSTILE_SECRET_KEY` | None | The secret key of the captcha; once set, every sign-in needs a good token |

The variables are listed in `web/.env.example` and `server/.env.example`. The server stops at start-up when one is invalid or the API key is missing.

Cloudflare Turnstile is the captcha. To turn it on, build the pages with the site key before the server gets the secret key; to turn it off, remove the secret key. When Cloudflare cannot judge a token, the sign-in goes on and the log has a warning.

## Run

Requirements: Node 24.15 or later and pnpm 11, with the gateway, `auth-service` and `seat-inventory-service` running and sections seeded as the [seat inventory README](../../services/seat-inventory-service/README.md) describes.

1. Install the packages and build the SDK:

   ```bash
   pnpm install
   pnpm --filter @slotgate/sdk run build
   ```

2. Create an API key as the [auth README](../../services/auth-service/README.md#api-keys) shows, and write it into `server/.env`, which git ignores, as `SLOTGATE_API_KEY=<key>`.

3. Start the server on `http://localhost:3001`:

   ```bash
   pnpm --filter demo-school-server run start
   ```

4. Start the pages on `http://localhost:3000`, the default origin in the gateway's `CORS_ALLOWED_ORIGINS`:

   ```bash
   pnpm --filter demo-school-web run dev
   ```

5. Sign in on the page with a seeded account.

## Test

```bash
pnpm --filter demo-school-web run test
pnpm --filter demo-school-server run test
```

## Details

| Path | Holds |
|---|---|
| `web/src/pages/sections/` | The list of sections at `/`, where a student holds seats; only the pages check the school's rules |
| `web/src/pages/sections/selected-holds.tsx` | The chosen sections below the list, and the button that confirms them |
| `web/src/pages/registrations/`, `web/src/pages/profile/` | The registration result and the student's profile |
| `web/src/app/seat-counts.ts` | The seats left, as Slot Gate streams them |
| `web/src/app/sign-in.tsx` | The sign-in page, which shows the seeded accounts, and the session |
| `web/functions/` | The function of Cloudflare Pages that forwards `/api` to the server, so the cookie stays `SameSite=Strict` ([ADR-0020](../../docs/adr/0020-host-the-demo-school-publicly-with-seeded-accounts.md)) |
| `web/src/app/ticket.ts` | The `getTicket` of the SDK, which keeps a ticket until 30 seconds before it expires |
| `server/src/app.ts` | The routes, the session cookie and the error bodies |
| `server/src/tickets.ts` | `issueTicket`, which asks Slot Gate for a student ticket with the API key of the school |
| `server/src/captcha.ts` | The check of a captcha token, which `web/src/app/turnstile.ts` gets |
| `server/src/accounts.ts` | The seeded accounts, with scrypt hashes of the passwords |

The seeded accounts, `sv01` to `sv03`, are fictional students. Their passwords are in `web/src/app/demo-accounts.ts`.

The session cookie is `HttpOnly` and `SameSite=Strict`, and holds a random ID only; sessions live in memory for 30 minutes. A new account needs the hash of its password:

```bash
pnpm --filter demo-school-server run hash-password demo-sv04
```
