# Event Ticket Booking System

A full-stack Event Ticket Booking System built for the Incubyte technical assessment using Test-Driven Development (TDD).

## Tech Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Backend:** Node.js, Express, TypeScript
- **Database:** PostgreSQL (`pg` with parameterized SQL queries)
- **Testing:** Vitest, Supertest, React Testing Library

## Prerequisites

- Node.js `v24+` and npm `v11+`
- PostgreSQL `18+` running locally on port `5432`

## Database Setup

Create the separate development and test databases:

```bash
createdb ticket_booking_dev
createdb ticket_booking_test
```

Configure environment variables in `backend/`:

```bash
cp backend/.env.example backend/.env
```

Ensure `backend/.env.test` sets `NODE_ENV=test` and `TEST_DATABASE_URL=postgresql://localhost:5432/ticket_booking_test`. Automated tests enforce test-database isolation and will not fall back to the development database.

## Installation

```bash
npm --prefix backend install
npm --prefix frontend install
```

## Running the Application

Start the backend (port `3001`) and frontend (port `5173`, proxies `/api` to `3001`) in separate terminals:

```bash
npm run dev:backend
npm run dev:frontend
```

## Testing & Verification

```bash
npm test          # Run backend and frontend test suites
npm run lint      # Run ESLint across backend and frontend
npm run format:check # Check Prettier formatting
npm run typecheck # Run TypeScript type checking
npm run build     # Build backend and frontend
```
