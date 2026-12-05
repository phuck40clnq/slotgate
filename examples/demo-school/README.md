# Trường Demo

A fictional school that plays a customer of Slot Gate: its pages call Slot Gate through the SDK, as a real school's pages would. For anyone who demonstrates Slot Gate or checks the SDK from a school's side.

## Why it exists

ADR-0009 decides that schools build their own pages on the SDK, and the demo school shows that flow with pages of its own. Its name, logo and colours belong to Slot Gate.

Its pages follow the course registration flow of Vietnam National University, Hanoi (VNU), at `dangkyhoc.vnu.edu.vn`, as closely as possible, rebuilt from nothing. Not an official page and not affiliated with VNU. All data is generated.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `VITE_SLOTGATE_URL` | `http://localhost:8080` | The gateway that the pages call directly, across origins |

The variables are listed in `web/.env.example`.

## Run

Requirements: Node 24.15 or later and pnpm 11, with the gateway, `auth-service` and `seat-inventory-service` running and sections seeded as the [seat inventory README](../../services/seat-inventory-service/README.md) describes.

1. Install the packages and build the SDK:

   ```bash
   pnpm install
   pnpm --filter @slotgate/sdk run build
   ```

2. Start the pages on `http://localhost:3000`, the default origin in the gateway's `CORS_ALLOWED_ORIGINS`:

   ```bash
   pnpm --filter demo-school-web run dev
   ```

3. Paste a development ticket when the page asks for one, such as the `token` that `POST /api/auth/login` returns.

## Test

```bash
pnpm --filter demo-school-web run test
```

Page tests render in `jsdom` with Testing Library and replace the SDK with a hand-written fake.

## Details

| Path | Holds |
|---|---|
| `web/src/pages/sections/` | The list of sections at `/`, with seats left and capacity |
| `web/src/app/dev-ticket.tsx` | The development ticket, kept in the `sessionStorage` of the tab, since the demo school has no server to issue tickets |
| `web/src/app/credit.ts` | The source credit that the footer of every page shows in Vietnamese |
