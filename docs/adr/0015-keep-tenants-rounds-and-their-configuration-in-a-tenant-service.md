# ADR-0015: Keep tenants, rounds and their configuration in a tenant service

## Status

Accepted

## Context

On `18376b1`, no code or contract names a tenant or a round, beyond a note in the auth contract. Each tenant needs its own rules, data and load limits ([product](../core/product.md)), read locally on the hot path (CORE-10, CORE-14) and carried by every record (CORE-11).

Official pages of six universities, read on 2026-12-18 and 2026-12-19, show what to cover:

| Practice | Sources |
|---|---|
| Rounds by cohort, then for everyone, then for adjustment | [National Economics University, 2026](https://fit.neu.edu.vn/post/thong-bao-thoi-khoa-bieu-ke-hoach-dang-ky-hoc-ky-thu-2026-dhcq), [University of Science Ho Chi Minh City, 2025](https://hcmus.edu.vn/thong-bao-dang-ky-hoc-phan-hoc-ky-1-nam-hoc-2025-2026-cho-sinh-vien-trinh-do-dai-hoc-he-chinh-quy/) |
| Credit caps per round or per student | National Economics University (18, then 25), [Vietnam National University regulation 3626 of 2022](https://ussh.vnu.edu.vn/vi/van-ban/detail/Quy-che-dao-tao-dai-hoc-tai-Dai-hoc-Quoc-gia-Ha-Noi-Ap-dung-tu-khoa-QH-2022-X-19452/) |
| A course's component classes taken together | [Hanoi University of Science and Technology regulation 4600 of 2023](https://soict.hust.edu.vn/wp-content/uploads/QCDT.pdf) |
| Sections open to one programme | [University of Engineering and Technology, 2023](https://uet.vnu.edu.vn/thoi-khoa-bieu-chinh-thuc-hoc-ky-nam-hoc-2023-2024/) |
| Sections registered by the school in advance | [University of Engineering and Technology, 2023](https://uet.vnu.edu.vn/thoi-khoa-bieu-chinh-thuc-hoc-ky-nam-hoc-2023-2024/), [National Economics University, 2026](https://fit.neu.edu.vn/post/thong-bao-thoi-khoa-bieu-ke-hoach-dang-ky-hoc-ky-thu-2026-dhcq) |
| Drops allowed in some periods only | Regulation 3626 |
| No waitlist, only requests or new sections | [University of Economics Ho Chi Minh City regulation 2517](https://daotao.ueh.edu.vn/quy-dinh-dang-ky-va-huy-hoc-phan-da-dang-ky-cua-sinh-vien-dai-hoc-chinh-quy-trong-dao-tao-theo-he-thong-tin-chi-tai-truong-dai-hoc-kinh-te-tp-ho-chi-minh/), [University of Engineering and Technology, faculty questions](https://www.fit.uet.vnu.edu.vn/sinh-vien/cac-cau-hoi-thuong-gap/) |

Assumption: schools need "at most one section" sets, such as one course's sections; no page states it.

Assumption: row-level security adds little to submission p99 when indexes lead with `tenant_id`. k6 measures it before and after (CORE-24).

## Options

| Choice | Chosen, and why | Rejected, and why |
|---|---|---|
| Owner of tenants, rounds, configuration and lists | A new `tenant-service`: nothing owns them (CORE-16), and it checks and versions lists while hot-path services only apply events | `user-service`: accounts mixed with registration rules; `seat-inventory-service`: that work on the submission database, and auth reading tenants from it |
| Owner of courses, credits and sets | `seat-inventory-service`, owner of sections (CORE-10) | `tenant-service`: sections become projections, and capacity changes wait for events |
| Isolation | Shared tables with `tenant_id` under row-level security, which filters a forgotten condition | A database or schema per tenant: migrations per tenant; tables per tenant: names built at run time invite SQL injection |
| Who may join | A list imported before opening: one local row per check, and a known size | Conditions in the student ticket: no count before opening |
| Import format | Comma-separated values (CSV), checked whole before applying | Spreadsheet workbooks: a parser dependency |
| Console | `console/` on the stack of [ADR-0010](0010-build-the-sdk-and-the-demo-school-in-typescript.md), through the gateway | Java pages: tied to one service; an admin library: large, hard to fit imports |
| Administrator token | A JWT with `scope` `admin` and a `tenant` claim | Told apart by path alone: a student ticket could reach administration |
| Waitlist | None: no page read has one | An optional setting that no school needs |

## Decision

Run `tenant-service` on port 8086 with its own PostgreSQL database. It owns tenants, terms, registration rounds, configuration versions and student lists, and publishes an event per change. The platform operator creates tenants with a command, like API keys in [ADR-0012](0012-issue-student-tickets-to-school-servers-that-present-an-api-key.md).

Tenants:

- Tenant tables have `tenant_id` under forced row-level security. Services connect as a role owning no table, and set the tenant per transaction from `X-Internal-Tenant-Id` or the event.
- An API key belongs to one tenant, and the student ticket gains a `tenant` claim (API-22), which the gateway passes in `X-Internal-Tenant-Id`.
- The gateway limits requests per tenant (CORE-04).
- The gateway allows cross-origin requests from origins each tenant registers, as ADR-0010 expects.
- Table keys include `tenant_id` from the start, so partitioning needs no code change while code identifies rows by UUID. A tenant's own database needs routing code and an ADR.

Rounds:

- A term groups the rounds that open its sections, and registrations and credit caps span them.
- A round, such as a cohort's window, has opening and closing times, one configuration version and one student list.
- A version holds ADR-0017's admission limits, ADR-0016's submission mode and drop settings, each set's kind (all together or at most one), and a default credit cap.
- Each save makes an immutable version. A round locks one at opening, and later saves apply to later rounds.

Student lists:

- A row holds the student ID of ADR-0012, never a name or student code (CORE-07), groups such as cohort, and an optional credit cap.
- Each import or edit makes a list version, also after opening.
- A student outside the list gets `403` `STUDENT_NOT_IN_ROUND` when joining and at submission.

Imports, one CSV each:

- Into `seat-inventory-service`: sections with course code, credits, capacity and allowed groups; sets and their sections; default registrations, claimed before opening under [ADR-0005](0005-claim-seats-with-an-atomic-conditional-update.md).
- Into `tenant-service`: student lists.

`seat-inventory-service` and `waiting-room-service` project versions and lists from events (CORE-10), so submissions and joins read local rows. Outcomes record both versions (CORE-06).

Administration:

- School administrators sign in to `console/` with email and password kept by `auth-service`, which issues their token; `user-service` keeps their profiles.
- The gateway accepts that token only on administration operations, and the student ticket only on student ones.
- `console/` adds no dependency beyond ADR-0010, and the [TypeScript standard](../standards/typescript.md) widens its scope to it.

## Consequences

Better:

- Tenants stay apart in rules, data and load, with the database guarding the data.
- Cohort windows, adjustment rounds and re-registration after unopened sections are plain rounds.

Worse:

- The platform runs one more service and database.
- A student added shortly before opening may be refused until projections catch up.
- A transaction without a tenant reads nothing instead of failing.
- Existing API keys need a tenant.
- [Product](../core/product.md) changes after acceptance (DOC-57): no waitlist, eligibility from imported lists, and new concepts and settings.

To watch: consumer lag before opening, submission p99 with row-level security, and 20,000-row import time.
