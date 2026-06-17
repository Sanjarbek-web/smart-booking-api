# Smart Booking API — MVP

A **NestJS + TypeORM + PostgreSQL** backend for an appointment booking platform (think: barbers, clinics, tutors). Clients browse verified providers and their services, see real available time slots based on each provider's working hours, book appointments, and leave reviews after completion. Providers manage their profile, services and schedule; admins manage categories and verify providers.

## Features

- **JWT authentication** (Passport) with role-based access: `CLIENT`, `PROVIDER`, `ADMIN`
- **Admin registration** gated by a secret key (no hardcoded admins)
- **Provider profiles** with admin verification
- **Categories & services** (services support soft-delete and decimal pricing)
- **Working hours** per weekday (upsert)
- **Available-slot calculation** from working hours minus existing bookings
- **Appointment lifecycle**: pending → confirmed → completed, plus reject / cancel (by client or provider)
- **Concurrency-safe booking** — overlap check runs inside a DB transaction with a per-provider advisory lock to prevent double-booking
- **Reviews** — one per completed appointment, by its client only
- **Validation** with `class-validator` + global `ValidationPipe` (whitelist, transform)
- **Security**: `helmet`, rate limiting (`@nestjs/throttler`), bcrypt password hashing, env validation
- **Swagger** API docs, **health check**, **unit tests** (Jest), **CI** (GitHub Actions)

## Tech Stack

NestJS · TypeScript · TypeORM · PostgreSQL · Passport JWT · class-validator · Swagger · Jest · helmet · @nestjs/throttler · Joi (env validation)

## Project Structure

```
src/
├── common/          # decorators, guards (JWT + roles), enums, interfaces
├── modules/
│   ├── auth/        # register/login, JWT strategy
│   ├── users/       # profiles, role management
│   ├── providers/   # provider profiles, verification
│   ├── categories/  # service categories (admin)
│   ├── services/    # provider-offered services
│   ├── working-hours/
│   ├── appointments/# booking, slots, lifecycle (+ pure util + tests)
│   └── reviews/
├── app.module.ts    # config + env validation, TypeORM, throttler
└── main.ts          # helmet, CORS, ValidationPipe, Swagger
```

## Getting Started

### Prerequisites
- Node.js 18+
- PostgreSQL running, with a database created (e.g. `smart_booking`)

### Setup
```bash
npm install
cp .env.example .env     # fill in DB creds, JWT secret, admin key
npm run start:dev
```
- Swagger: `http://localhost:3000/docs`
- Health: `GET http://localhost:3000/api/health`

### Tests
```bash
npm test            # unit tests
npm run test:cov    # with coverage
```

> If `npm install` fails building `bcrypt` native bindings on your machine, you can swap it for `bcryptjs` (same API, pure JS).

## Suggested Test Flow

Open `docs/mvp-test-flow.http` (VS Code REST Client) or use Swagger:

1. Register admin (with `adminSecret`) → provider → client
2. Admin creates a category
3. Provider creates profile → admin verifies it
4. Provider adds working hours → creates a service
5. Client checks available slots → books an appointment
6. Provider approves → completes it
7. Client leaves a review

## Design Notes

- **Booking concurrency.** The available-slot check and insert happen in one transaction, guarded by `pg_advisory_xact_lock(hashtext(providerId))`, so two simultaneous requests for the same provider are serialized. A production-grade alternative is a PostgreSQL exclusion constraint (`EXCLUDE USING gist` over a `tstzrange`), which enforces non-overlap at the database level.
- **Time handling.** Times are treated as UTC (the server is assumed to run in UTC). A future improvement is storing a timezone per provider.
- **MVP scope.** Uses `synchronize: true` in development for speed; in production this is disabled and schema changes should go through TypeORM migrations. Natural next steps: migrations, Docker Compose, refresh tokens, pagination on list endpoints, and integration (e2e) tests with a test database.
