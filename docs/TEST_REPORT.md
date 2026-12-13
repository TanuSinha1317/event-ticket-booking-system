# Test & Verification Report — Event Ticket Booking System

## 1. Testing Methodology

- **Process:** Strict **Red → Green → Refactor** Test-Driven Development (TDD). Failing tests were written and verified before each corresponding implementation.
- **Backend Automated Tests:** Vitest + Supertest executing against a real, isolated PostgreSQL test database (`ticket_booking_test`). Database isolation is enforced in `backend/src/config/env.ts` (`resolveDatabaseUrl`), which refuses to run tests against `ticket_booking_dev`.
- **Frontend Automated Tests:** Vitest + React Testing Library + `@testing-library/user-event` in `jsdom`, mocking `globalThis.fetch` to verify UI state, form validation, accessibility roles, error/success banners, disabled states, and role-based navigation.
- **Live API & Chrome Browser Verification:** Executed against the live Express backend (`http://localhost:3001`), Vite frontend (`http://localhost:5173`), and PostgreSQL development database (`ticket_booking_dev`) without mocks.

---

## 2. Automated Test Suite Results (`npm test`)

### Backend (`npm --prefix backend test` — `vitest run`)
**Total: 10 test files passed | 74 tests passed | 0 failed**

| Test File | Scope Covered | Passed | Failed |
| :--- | :--- | :---: | :---: |
| `src/app.test.ts` | Health endpoint & test DB isolation enforcement | 3 | 0 |
| `src/auth/register.test.ts` | Registration, BCrypt hash (`bcrypt.compare`), 72-byte limit, email normalization, 400/409 validation, malformed JSON | 9 | 0 |
| `src/auth/login.test.ts` | Login, JWT claims & 1h expiry, email normalization, generic 401 errors, 400 validation | 4 | 0 |
| `src/auth/adminSeed.test.ts` | Predefined `ADMIN` seeding, idempotent re-runs, seeded admin login | 3 | 0 |
| `src/middleware/auth.middleware.test.ts` | Missing/invalid/expired JWT (`401`), valid JWT, `CUSTOMER` rejection (`403`), `ADMIN` access (`200`) | 6 | 0 |
| `src/events/events.create.test.ts` | Admin `POST /api/events`, `EVTYYNNNN` IDs, `availableSeats = totalCapacity`, 401/403/400/409 | 7 | 0 |
| `src/events/events.manage.test.ts` | `PUT /api/events/:id` (immutable `eventId`, 409, 400, 404), `DELETE /api/events/:id` (soft delete), `POST /api/events/:id/add-seats` | 12 | 0 |
| `src/events/events.discovery.test.ts` | `GET /api/events` & `GET /api/events/search` (past/cancelled exclusion, sold-out visibility, all 5 filters, 400 ranges) | 10 | 0 |
| `src/bookings/bookings.create.test.ts` | `POST /api/events/:id/book`, `BKG-YYYY-NNNNNN` IDs, price snapshot, concurrency, rollback trigger, `Idempotency-Key` | 9 | 0 |
| `src/bookings/bookings.manage.test.ts` | `GET /api/bookings/me`, `POST /api/bookings/:id/cancel`, owner/cutoff/concurrency/rollback checks, event delete & capacity integrity | 11 | 0 |

### Frontend (`npm --prefix frontend test` — `vitest run`)
**Total: 5 test files passed | 22 tests passed | 0 failed**

| Test File | Scope Covered | Passed | Failed |
| :--- | :--- | :---: | :---: |
| `src/App.test.tsx` | Application shell heading | 1 | 0 |
| `src/features/auth/AuthFlow.test.tsx` | Landing portal, customer register/login, admin-only login, error alerts, role-based nav, logout | 7 | 0 |
| `src/features/events/EventDiscoveryBooking.test.tsx` | Discovery loading/empty/error states, search filters, sold-out/started disablement, booking + `Idempotency-Key` | 6 | 0 |
| `src/features/bookings/MyBookings.test.tsx` | `My Bookings` rendering, preserved prices, cancel eligibility, status update on cancel | 2 | 0 |
| `src/features/events/AdminEvents.test.tsx` | `ADMIN` create/edit/add-seats/delete, error/success banners, list refresh, `CUSTOMER` restriction | 6 | 0 |

**Combined Automated Total: 15 test files passed | 96 tests passed | 0 failed**

---

## 3. Specialized Verification Highlights (Automated PostgreSQL Integration)

- **Concurrency Testing:**
  - `bookings.create.test.ts`: Two concurrent `POST /api/events/:id/book` requests (`3` tickets each) competing for `5` remaining seats resulted in `[201, 409]`, `2` seats remaining, and `1` booking row.
  - `bookings.manage.test.ts`: Two concurrent `POST /api/bookings/:id/cancel` requests for the same booking resulted in `[200, 409]` and single seat restoration.
- **Transaction Rollback Testing:**
  - `bookings.create.test.ts`: A temporary PostgreSQL `BEFORE INSERT ON bookings` trigger forced an insert failure after seat deduction; transaction rolled back cleanly (`500`, `available_seats` preserved at `10`, `0` bookings).
  - `bookings.manage.test.ts`: A temporary `BEFORE UPDATE ON events` trigger forced seat-restoration failure during cancellation; transaction rolled back cleanly (`500`, booking remained `CONFIRMED` with `cancelled_at = NULL`).
- **Authentication, Authorization & Idempotency:**
  - Verified `401` for missing/invalid/expired JWTs, `403` for `CUSTOMER` on admin routes and non-owner cancellations, `400` on `ADMIN` self-registration attempts, and `Idempotency-Key` replay returning the original booking without double-deducting seats.

---

## 4. Live API Verification (`http://localhost:3001` + `ticket_booking_dev`)

Executed unmocked end-to-end HTTP requests against the running Express server and PostgreSQL development database:
- Customer registration (`201`), customer login (`200`), seeded admin login (`200`).
- Admin event creation (`201`, `EVT260001`), filtered search (`200`), customer booking (`201`, `BKG-2026-000001`), idempotent replay (matched booking ID), `add-seats` (`200`), `PUT /api/events/:id` price update (`250`), `GET /api/bookings/me` preserving original `100` unit price, customer cancellation (`200`, `CANCELLED`), and admin `DELETE /api/events/:id` (`200`, cancelling active `CONFIRMED` booking).

---

## 5. Actual Chrome Browser & Responsive UI Verification (`http://localhost:5173`)

Executed in Google Chrome against the live Vite frontend, Express backend, and `ticket_booking_dev`:
- **Desktop (`1280x800`):** Verified landing page, customer registration/login, admin login, event creation, event editing, seat addition, customer search/reset, ticket booking confirmation, sold-out button disablement, `My Bookings` price preservation, booking cancellation + seat restoration, event deletion, and logout.
- **Mobile (`390x844`):** Verified responsive single-column filter stacking, clean navigation wrapping, and zero horizontal overflow.
- **Screenshots:** Saved in `docs/screenshots/01-landing-page.png` through `08-mobile-responsive.png`.

---

## 6. Known Issues & Limitations

- **Cosmetic Dev 404:** Browser DevTools logged a `404` for `/favicon.ico` (no favicon bundled).
- **In-Memory Session:** JWTs are held in React memory per the Technical Design Document; full browser reload clears the session and returns to the landing page.
- **Admin Event List Scope:** Admin `Manageable Events` queries `GET /api/events` (active upcoming events), matching the approved 11-endpoint API surface.
