# Smart Booking API

Appointment booking backend built with NestJS 11, TypeScript, TypeORM and PostgreSQL.
Clients book verified providers; providers manage services and working hours;
admins verify providers and manage categories.

## Features

- JWT authentication and database-backed role checks (`CLIENT`, `PROVIDER`, `ADMIN`).
- Provider profiles, verification, service categories and soft-deactivated services.
- UTC working hours and available slots calculated on request.
- Transactional booking with a per-provider PostgreSQL advisory lock and SQL overlap checks.
- Row-locked appointment transitions: pending → confirmed → completed, or cancellation/rejection.
- Reviews restricted to the client of a completed appointment.
- Swagger, input validation, Helmet, rate limiting and configurable CORS.
- Slot unit tests and HTTP integration tests against PostgreSQL; GitHub Actions runs both.

## Run locally

Requires Node.js 22+ and PostgreSQL. Create an empty database named `smart_booking` first.

```sh
git clone https://github.com/Sanjarbek-web/smart-booking-api.git
cd smart-booking-api
npm ci
cp .env.example .env
# Windows PowerShell: Copy-Item .env.example .env
```

Fill in database credentials and use separate random values for `JWT_ACCESS_SECRET`
and `ADMIN_REGISTRATION_KEY`. Generate a secret with:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
npm run start:dev
```

Swagger: http://localhost:3000/docs · Health: http://localhost:3000/api/health

Use the admin registration key only locally or in a trusted administrative setup.
Never put it in a public frontend. `CLIENT_URL` is a comma-separated CORS allowlist.

## Try the flow

1. Register an admin with `adminSecret`, a provider and a client in Swagger.
2. Create a provider profile, then verify it as admin.
3. As provider, add working hours for the intended UTC weekday and create a service.
4. Request available slots, then book a future slot as client.
5. Approve as provider. Completion is allowed only after the appointment ends.
6. Leave a review as the client, or cancel an active appointment.

`docs/mvp-test-flow.http` is another starting point; replace IDs, tokens and the date.

## Checks

```sh
npm run build
npm run lint
npm test
npm run test:cov
```

Integration tests **clear the public schema** of a dedicated test database. Create
`booking_test`, set the connection variables from `.env.example`, and set
`TEST_DB_NAME=booking_test`. Test databases must end in `_test`.

```sh
# Bash; in PowerShell use $env:TEST_DB_NAME = 'booking_test'
TEST_DB_NAME=booking_test npm run test:integration
```

Coverage includes concurrent double-booking, past bookings, booked-slot exclusion,
role changes, forbidden transitions and cancellation. CI provides PostgreSQL 16.

## Design choices and limits

Intervals are half-open: one appointment can start exactly when another ends.
Slots use the service duration as a grid starting at opening time. All schedule
values are UTC; provider-specific timezones and overnight shifts are not implemented.
The slot list is advisory; booking rechecks overlap inside a transaction.

Advisory locks serialize booking requests for a provider. Appointment status changes
lock their row so concurrent transitions cannot overwrite each other. Role checks
read the current database role, so an old admin token cannot retain admin access.

This is a portfolio MVP. Development creates/updates tables with TypeORM synchronize;
production disables it. Production schema migrations, refresh sessions, pagination,
and coordination of schedule/service edits with in-flight bookings remain future work.
Do not enable synchronize on a production database. Tests demonstrate the covered
scenarios, not a guarantee that every possible bug is absent.

## Dependency review

Runtime dependency audit on 2026-11-12: no high/critical advisories. Three moderate
entries remain in the TypeORM 0.3 → glob/minimatch chain (GHSA-3g3m-2fjr-6pw4,
GHSA-g3hv-75wg-m249). This app uses registered entity classes and does not accept
user-controlled glob patterns. Removing the remaining chain requires a separately
validated ORM/dependency upgrade; it is not hidden with an audit ignore rule.
