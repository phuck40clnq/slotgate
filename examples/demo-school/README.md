# Trường Demo

A fictional school that plays a customer of Slot Gate: its server signs its students in, and its pages call Slot Gate through the SDK, as a real school's would. For anyone who demonstrates Slot Gate or checks the SDK.

## Why it exists

ADR-0009 decides that schools build their own pages on the SDK, and the demo school shows that flow with pages of its own. Its name, logo and colours belong to Slot Gate.

Its pages follow the course registration flow of Vietnam National University, Hanoi (VNU), at `dangkyhoc.vnu.edu.vn`, rebuilt from nothing. Not an official page and not affiliated with VNU. All data is generated.

## API and events

The server answers the pages of the school only, never Slot Gate. Every error body holds a `code` and a `message`.

| Route | Purpose |
|---|---|
| `POST /api/session` | Signs a seeded student in with a username and a password, and sets the session cookie |
| `GET /api/session` | Names the signed-in student, or answers `401` |
| `DELETE /api/session` | Signs the student out |
| `POST /api/tickets` | Hands the SDK a student ticket for the signed-in student, with the time it expires |
| `GET /api/catalog` | The generated data of `server/src/catalog.ts`: each section by its Slot Gate code, the credits allowed and the time zone |

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `VITE_SLOTGATE_URL` | `http://localhost:8080` | The gateway that the pages call directly, across origins |
| `SCHOOL_SERVER_URL` | None | The server that the pages reach through `/api` on Cloudflare Pages; a local run uses the Vite proxy |
| `HOST` | `127.0.0.1` | Where the server listens |
| `PORT` | `3001` | The port of the server |
| `COOKIE_SECURE` | `false` | `true` marks the session cookie `Secure` |
| `SLOTGATE_URL` | `http://localhost:8080` | The gateway that the server asks for student tickets |
| `SLOTGATE_API_KEY` | None | The API key of the school at Slot Gate, a secret that only the server holds |

The variables are listed in `web/.env.example` and `server/.env.example`. The server stops at start-up when one is missing or invalid.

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

5. Sign in on the page with a seeded account. The Vite proxy forwards `/api` to the server, and the pages get each student ticket from it.

## Test

```bash
pnpm --filter demo-school-web run test
pnpm --filter demo-school-server run test
```

Server tests call the routes with `inject`.

## Details

| Path | Holds |
|---|---|
| `web/src/pages/sections/` | The list of sections at `/` with the school's data, where a student holds seats; only the pages check the school's rules |
| `web/src/pages/sections/selected-holds.tsx` | The chosen sections below the list, with their credits: held seats count down, soonest first, and one button confirms them all |
| `web/src/pages/registrations/` | The registration result at `/registrations`, with totals |
| `web/src/pages/profile/` | The student's profile at `/profile` |
| `web/src/app/seat-counts.ts` | The seats left that Slot Gate streams while the tab is shown |
| `web/src/app/sign-in.tsx` | The sign-in form, which shows the seeded accounts, and the session |
| `web/functions/` | The function of Cloudflare Pages that forwards `/api` to the server, so the cookie stays `SameSite=Strict` ([ADR-0020](../../docs/adr/0020-host-the-demo-school-publicly-with-seeded-accounts.md)) |
| `web/src/app/ticket.ts` | The `getTicket` of the SDK, which keeps a ticket until 30 seconds before it expires |
| `web/src/app/credit.ts` | The source credit that the footer of every page shows in Vietnamese |
| `server/src/app.ts` | The routes, the session cookie and the error bodies |
| `server/src/tickets.ts` | `issueTicket`, which asks Slot Gate for a student ticket with the API key of the school |
| `server/src/accounts.ts` | The seeded accounts, with scrypt hashes of their passwords only |

The seeded accounts are fictional students, whose passwords are in `web/src/app/demo-accounts.ts`:

| Username | Student ID |
|---|---|
| `sv01` | `dea3699b-4059-47fd-90f9-b43d18cdb65f` |
| `sv02` | `08583d6b-695c-40b9-b9e9-8280a79ac1e7` |
| `sv03` | `88291a34-0bb1-480d-9642-c5de8c671e86` |

The session cookie is `HttpOnly` and `SameSite=Strict`, and holds a random ID only; sessions live in memory for 30 minutes. A new account needs the hash of its password:

```bash
pnpm --filter demo-school-server run hash-password demo-sv04
```
