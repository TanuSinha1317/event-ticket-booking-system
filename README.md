# Event Ticket Booking System

A full-stack Event Ticket Booking System built for the Incubyte technical assessment using strict **Test-Driven Development (TDD)** (Red → Green → Refactor).

## Overview & Problem Statement

Managing event ticket inventory reliably requires strict consistency between seat availability, booking records, and user permissions. This application provides:
- **Role-based authentication** separating public customer registration/login from predefined administrator access.
- **Admin event inventory management** for creating, updating, soft-deleting, and expanding seat capacity for events.
- **Customer event discovery & booking** with multi-criteria search/filtering, transactional seat deduction, optional idempotency protection, and owner-only cancellation with atomic seat restoration.

---

## Implemented Features

### Authentication & Access Control
- Public customer registration (`CUSTOMER` role only; unauthorized `ADMIN` assignment rejected with `400`).
- Email normalization (`trim().toLowerCase()`) and BCrypt password hashing (`10` salt rounds, minimum `8` characters, `72`-byte BCrypt limit enforced).
- Login issuing 1-hour signed JWTs (`userId`, `role`, `sub`, `exp`) with generic `401` errors for invalid credentials.
- Idempotent predefined `ADMIN` seeding via environment variables (`ON CONFLICT (email) DO NOTHING`).
- JWT authentication (`401`) and role-based authorization (`403`) middleware.

### Admin Event Management
- Create events with unique `eventCode`, automatically generated permanent `EVTYYNNNN` public Event IDs, and `availableSeats = totalCapacity`.
- Update event details while preserving immutable `eventId` and rejecting capacity reductions below confirmed ticket quantities (`409`).
- Soft-delete events (`status = 'CANCELLED'`) while atomically cancelling associated `CONFIRMED` bookings and preserving historical records.
- Add seats (`{"seats": 50}`) atomically increasing both `totalCapacity` and `availableSeats`.

### Customer Event Discovery, Booking & My Bookings
- List upcoming `ACTIVE` events (including sold-out upcoming events; excluding past and `CANCELLED` events).
- Search and filter upcoming events by `name`, `venue`, `category`, date range (`startDate`/`endDate`), and price range (`minPrice`/`maxPrice`).
- Book tickets transactionally (`{"tickets": 2}`) with `BKG-YYYY-NNNNNN` public Booking IDs, immutable `ticketPrice` / `totalAmount` snapshots, row-level concurrency protection, rollback on failure, and optional `Idempotency-Key` header support.
- View personal booking history (`CONFIRMED` and `CANCELLED`) with preserved original prices, and cancel eligible upcoming `CONFIRMED` bookings atomically restoring seats.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4
- **Backend:** Node.js, Express 5, TypeScript
- **Database:** PostgreSQL (`pg` driver with parameterized SQL queries; no ORM)
- **Security:** `bcryptjs`, `jsonwebtoken`, role-based access control
- **Testing:** Vitest, Supertest, React Testing Library, `@testing-library/user-event`

---

## Layered Monolithic Architecture

```text
React SPA (In-Memory JWT, Feature Views)
   │  fetch (/api/* via Vite proxy)
   ▼
Express Routes & Auth/Role Middleware
   │
   ▼
Controllers (HTTP parsing & status codes)
   │
   ▼
Services (Input validation & business rules)
   │
   ▼
Repositories (Parameterized SQL & PostgreSQL transactions)
   │
   ▼
PostgreSQL (users, events, bookings, public_id_counters)
```

---

## Project Folder Structure

```text
ticket_booking/
├── backend/
│   ├── migrations/              # Versioned SQL migrations (001_users, 002_events, 003_bookings)
│   ├── src/
│   │   ├── auth/                # Registration, login, admin seed tests & CSR modules
│   │   ├── bookings/            # Booking creation, My Bookings, cancel tests & CSR modules
│   │   ├── config/              # Environment & DB URL isolation
│   │   ├── db/                  # pg Pool, advisory-locked migration runner, admin seeder
│   │   ├── events/              # Event CRUD, search, add-seats tests & CSR modules
│   │   ├── middleware/          # JWT authenticate, requireRole, centralized errorHandler
│   │   ├── test/                # Vitest globalSetup (runs migrations on test DB)
│   │   ├── app.ts               # Express app factory
│   │   └── server.ts            # HTTP server entrypoint
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── features/
│   │   │   ├── auth/            # AuthPortal, auth API/types, AuthFlow tests
│   │   │   ├── bookings/        # MyBookingsView, bookings API/types, MyBookings tests
│   │   │   └── events/          # EventDiscoveryView, AdminEventsView, events API/tests
│   │   ├── shared/              # Shared fetch API client (apiRequest, ApiError)
│   │   └── App.tsx              # In-memory auth session & role-based navigation
│   └── package.json
├── docs/
│   ├── screenshots/             # Verified application screenshots
│   └── TEST_REPORT.md           # Automated, live API, and browser verification report
├── prompts/                     # Original AI conversation exports / share links
├── .env.example
└── package.json
```

---

## Prerequisites

- **Node.js** `v24+` and **npm** `v11+`
- **PostgreSQL** `18+` running locally on port `5432`

---

## Installation & Setup

### 1. Install Dependencies

```bash
npm --prefix backend install
npm --prefix frontend install
```

### 2. Create Separate Development & Test Databases

```bash
createdb ticket_booking_dev
createdb ticket_booking_test
```

### 3. Configure Environment Variables

Copy the example environment file into `backend/`:

```bash
cp backend/.env.example backend/.env
```

Update `backend/.env` with your local values (never commit `.env` files):

```env
NODE_ENV=development
PORT=3001
CORS_ORIGIN=http://localhost:5173
DATABASE_URL=postgresql://localhost:5432/ticket_booking_dev
TEST_DATABASE_URL=postgresql://localhost:5432/ticket_booking_test
JWT_SECRET=replace-with-a-secure-jwt-secret
ADMIN_NAME=System Admin
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=replace-with-a-secure-admin-password
```

Ensure `backend/.env.test` sets `NODE_ENV=test`, `TEST_DATABASE_URL=postgresql://localhost:5432/ticket_booking_test`, and a test-only `JWT_SECRET`. Automated tests enforce strict isolation and refuse to fall back to `ticket_booking_dev`.

### 4. Run Database Migrations & Seed Predefined Admin

```bash
npm --prefix backend run migrate
npm --prefix backend run seed:admin
```

### 5. Start Backend & Frontend Servers

Start the backend (`http://localhost:3001`) and frontend (`http://localhost:5173`, proxying `/api` to `3001`) in separate terminals:

```bash
npm run dev:backend
npm run dev:frontend
```

---

## Mandatory API Endpoints (11/11)

| Method & Path | Access | Request Body / Query | Success Status |
| :--- | :--- | :--- | :--- |
| `POST /api/auth/register` | Public (`CUSTOMER` only) | `{ name, email, password }` | `201` |
| `POST /api/auth/login` | Public | `{ email, password }` | `200` |
| `POST /api/events` | `ADMIN` | `{ eventCode, name, category, venue, eventDatetime, ticketPrice, totalCapacity, ... }` | `201` |
| `GET /api/events` | Authenticated | — | `200` |
| `GET /api/events/search` | Authenticated | `?name=&venue=&category=&startDate=&endDate=&minPrice=&maxPrice=` | `200` |
| `PUT /api/events/:id` | `ADMIN` | `{ eventCode, name, category, venue, eventDatetime, ticketPrice, totalCapacity, ... }` | `200` |
| `DELETE /api/events/:id` | `ADMIN` | — | `200` |
| `POST /api/events/:id/add-seats` | `ADMIN` | `{ seats }` | `200` |
| `POST /api/events/:id/book` | Authenticated | `{ tickets }` + optional `Idempotency-Key` header | `201` |
| `GET /api/bookings/me` | Authenticated | — | `200` |
| `POST /api/bookings/:id/cancel` | Booking Owner | — | `200` |

---

## Testing & Verification

```bash
npm test            # Run backend (74 tests) and frontend (22 tests) suites
npm run lint        # Run ESLint across backend and frontend
npm run format:check # Check Prettier formatting
npm run typecheck   # Run TypeScript type checking
npm run build       # Build backend and frontend
```

**Latest Verified Results:**
- **Backend (`vitest run`):** `10` test files passed, `74` tests passed
- **Frontend (`vitest run`):** `5` test files passed, `22` tests passed
- **Formatting, Lint, Typecheck & Build:** All passed

See [docs/TEST_REPORT.md](docs/TEST_REPORT.md) for the complete test, live API, and browser verification report.

---

## Screenshots

| Public Landing Page | Customer Registration |
| :---: | :---: |
| ![Landing Page](docs/screenshots/01-landing-page.png) | ![Customer Register](docs/screenshots/02-customer-register.png) |

| Admin Create Event | Admin Event Management |
| :---: | :---: |
| ![Admin Create Event](docs/screenshots/03-admin-create-event.png) | ![Admin Event Management](docs/screenshots/04-admin-event-management.png) |

| Customer Event Discovery & Filters | Booking Confirmation |
| :---: | :---: |
| ![Customer Discovery](docs/screenshots/05-customer-event-discovery.png) | ![Booking Confirmation](docs/screenshots/06-booking-confirmation.png) |

| My Bookings & Cancellation | Mobile Responsive View (`390x844`) |
| :---: | :---: |
| ![My Bookings](docs/screenshots/07-my-bookings.png) | ![Mobile Responsive](docs/screenshots/08-mobile-responsive.png) |

---

## Key Technical Decisions & Rationale

1. **Parameterized SQL with `pg` (No ORM):** Explicit control over PostgreSQL row locks (`FOR UPDATE`), conditional atomic updates, and transaction boundaries without ORM abstraction overhead.
2. **Consistent Event-Row-First Locking Order:** Booking creation, booking cancellation, event updates, and event deletion lock `events` rows before `bookings` rows to prevent deadlocks under concurrent load.
3. **Database-Backed Public ID Counters:** `public_id_counters` atomically allocates `EVTYYNNNN` and `BKG-YYYY-NNNNNN` identifiers via `INSERT ... ON CONFLICT DO UPDATE`, avoiding unsafe `MAX(id)+1` patterns.
4. **Optional `Idempotency-Key` Support:** Enforced via a partial unique index `(user_id, idempotency_key) WHERE idempotency_key IS NOT NULL` so legitimate repeat bookings without a key remain unrestricted while retried requests do not duplicate bookings.
5. **In-Memory Frontend JWT Storage:** Access tokens are kept in React state (cleared on logout/reload) to avoid `localStorage` XSS exposure.

---

## Known Limitations & Future Scope

- **Known Limitations:**
  - In-memory JWT storage clears the session on full browser page reload (re-login required).
  - Admin `Manageable Events` lists active upcoming events via `GET /api/events` (no separate historical/cancelled admin listing endpoint in the core 11-endpoint API).
  - No `/favicon.ico` asset is bundled (cosmetic `404` in dev tools).
- **Future Scope (Explicitly Deferred per PRD v1.2):**
  - Real payment gateway integration and refunds, email/SMS notifications and 7/3/1-day reminders, partial cancellations, Excel/CSV exports, and multi-organizer accounts.

---

## My AI Usage

### AI Tools Used
- **ChatGPT:** Used during planning and architecture phases for requirement analysis against the Incubyte assessment, drafting the PRD v1.2 and Technical Design Document, planning Red-Green-Refactor test scenarios, preparing structured TDD prompts, and reviewing implementation alignment.
- **Antigravity:** Used inside the IDE for generating test suites, implementing backend/frontend TypeScript modules and SQL migrations, running automated checks, debugging concurrency/transaction edge cases, and performing live API and Chrome browser verification.

### Human Involvement & Workflow
- Human developer reviewed and approved the PRD, Technical Design Document, and API contracts before implementation.
- Strict **Red → Green** TDD discipline was enforced manually: every feature began with failing tests (`test(...)` commits), followed by minimal implementation (`feat(...)` commits), with manual review and Git commits performed by the developer at each stage.
- AI-generated SQL queries, transaction locking order, BCrypt/JWT handling, and validation rules were reviewed against the assessment requirements before committing.

### Limitations & Lessons Learned
- AI tools accelerate boilerplate and test scaffolding, but require explicit constraints (scope control, locking order, and contract verification) to prevent over-engineering or subtle race conditions (such as parallel Vitest migration races, resolved via PostgreSQL advisory locks and `globalSetup`).
- *(Note: Add any personal reflections from your interview/assessment experience here before final submission if desired.)*
