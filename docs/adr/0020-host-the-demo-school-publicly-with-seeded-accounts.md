# ADR-0020: Host the demo school publicly with seeded accounts

## Status

Accepted

## Context

[ADR-0009](0009-serve-schools-through-an-api-and-an-sdk.md) ends its decision with "The demo school is never hosted publicly, because its pages follow a real school's flow". Whoever wants to see Slot Gate must therefore run three services, a database and the demo school on their own machine. The supervisor of the project and a school that considers Slot Gate will not do that.

The reason behind the ban still holds. The pages follow the registration flow of Vietnam National University, Hanoi (VNU), and open with a sign-in form. On a public address, a VNU student could take them for the real site.

Constraints:

- Data is simulated, and no real personal data enters a database or a log (CORE-07).
- The first deployment uses free plans: Cloudflare Pages for the pages, Render for the services and the demo school's server, Supabase for PostgreSQL.
- The session cookie of the demo school is `SameSite=Strict`, so a browser sends it only when the page and `/api` share one site.
- Cloudflare Pages [cannot proxy to another domain](https://developers.cloudflare.com/pages/configuration/redirects/) through its redirects file.
- A free service on Render has [0.1 CPU and 512 MB of memory](https://render.com/docs/free), and stops after 15 minutes without a request.

No measurement forces this decision. Prediction: a visitor with the link reaches the list of sections without installing anything.

## Options

What a visitor can open:

- **The demo school on the internet, with seeded accounts only:** chosen. A visitor sees the whole flow and needs no account of their own.
- **A video and a guide to run it locally, as ADR-0009 decides:** rejected. Nobody can try it, and it does not show that Slot Gate runs outside one laptop.
- **The demo school behind one shared password for the whole site:** rejected. Every person who gets the link must also get the password, and the seeded accounts already limit what a visitor can do.
- **Pages with a layout unlike any real school:** rejected for now. The familiar flow is what the demo shows, and new pages take weeks.

How a visitor signs in:

- **A form with a username and a password, and the seeded accounts shown below it:** chosen. The demo must look like a real system, which asks for both.
- **One button for each seeded student, and no field to type in:** rejected. Nobody could type a real password, but no real school signs its students in like that.

How the pages reach the demo school's server:

- **A function of Cloudflare Pages that forwards `/api` to the server:** chosen. The browser sees one address, so the cookie stays `SameSite=Strict`.
- **The pages call the server on its own domain:** rejected. The cookie would need `SameSite=None`, which sends it from any site.
- **The server serves the pages too:** rejected. The pages would wait for a sleeping service before showing anything.

## Decision

Host the demo school on the internet, under these conditions:

- Only the seeded accounts exist. Nobody can register, and the server stores no account that a visitor types.
- The sign-in form shows the seeded usernames and passwords, and says in Vietnamese that the students are made up and that nobody should type a real school account.
- The demo school's server never logs what a visitor types, neither the username nor the password.
- The footer of every page keeps the source credit of ADR-0009. The name, logo and colours stay ours, and the address contains neither `vnu` nor the name of a real school.
- Every response of the pages carries `X-Robots-Tag: noindex`, so that a student who searches for the registration site does not find this one.
- A function of Cloudflare Pages forwards `/api/*` to the demo school's server and changes nothing else. The software development kit (SDK) still calls the gateway directly, across origins.
- The demo school's server gets its student tickets from Slot Gate with an API key ([ADR-0012](0012-issue-student-tickets-to-school-servers-that-present-an-api-key.md)). The key stays on that server.
- `auth-service` refuses registration and sign-in by password outside the `local` profile, and the services refuse requests that skip the gateway ([ADR-0021](0021-admit-only-requests-that-carry-the-secret-of-the-gateway.md)). A ticket of the demo school is then the only way to hold a seat.
- No load test targets this deployment.

This replaces the last paragraph of the decision of ADR-0009, on the public demo. The rest of ADR-0009 stands, its bans on copying a real school's site included.

## Consequences

Better:

- Anyone with the link sees Slot Gate work in a browser.
- The demo school runs as a customer's site would: its own server, its own address, an API key, and calls across origins.
- Problems of a real deployment appear early, such as cold starts, cookies across sites and secrets.

Worse:

- Every visitor shares three students. One visitor sees and changes the holds of another, and confirmed seats are never given back.
- Seats run out over time. Until a scheduled reset exists, the operator empties the database by hand.
- The first visitor after a quiet period waits while the services start. Assumption: this takes minutes rather than seconds, because `auth-service` used 28 s of processor time to start on the development laptop on 2026-12-21, and Render gives 0.1 CPU.
- The free plans set the limits: 750 hours a month [for all services of the workspace](https://render.com/docs/free), so the services cannot all stay awake for a whole month.
- A visitor who does not read the notice can still type a real password, because the page resembles a real flow. It reaches the demo school's server, which neither stores nor logs it.
- Anyone can send sign-in attempts, and each one costs a password hash on a small server.

To watch:

- The number of refused sign-ins, without the username. After an unusual rise, take the pages down first and look for the reason after.
- The hours left in the Render workspace.
