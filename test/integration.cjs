const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Client } = require("pg");
const request = require("supertest");
const { NestFactory } = require("@nestjs/core");
const { ValidationPipe } = require("@nestjs/common");
const { DataSource } = require("typeorm");

test("booking API with PostgreSQL", async (t) => {
  const database = process.env.TEST_DB_NAME;
  assert.ok(
    database?.endsWith("_test"),
    "TEST_DB_NAME must end in _test (dedicated disposable database)",
  );
  process.env.DB_NAME = database;
  process.env.NODE_ENV = "test";
  process.env.JWT_ACCESS_SECRET ||= "local-integration-test-secret-only";
  process.env.ADMIN_REGISTRATION_KEY ||= "local-integration-admin-key";
  const client = new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database,
  });
  await client.connect();
  await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
  await client.end();
  const { AppModule } = require("../dist/app.module");
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix("api");
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await app.init();
  t.after(() => app.close());
  const api = request(app.getHttpServer());
  const ds = app.get(DataSource);
  async function register(role) {
    const r = await api
      .post("/api/auth/register")
      .send({
        fullName: role,
        email: `${role.toLowerCase()}@example.com`,
        password: "Test-password-123",
        role,
        ...(role === "ADMIN"
          ? { adminSecret: process.env.ADMIN_REGISTRATION_KEY }
          : {}),
      });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    return r.body;
  }
  const admin = await register("ADMIN"),
    provider = await register("PROVIDER"),
    customer = await register("CLIENT");
  const auth = (user) => ({ Authorization: `Bearer ${user.accessToken}` });
  let r = await api
    .post("/api/providers/me")
    .set(auth(provider))
    .send({ displayName: "Test provider", bio: "Test provider" });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const providerId = r.body.id;
  r = await api
    .patch(`/api/providers/${providerId}/verify`)
    .set(auth(admin))
    .send({});
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const future = new Date();
  future.setUTCDate(future.getUTCDate() + 7);
  future.setUTCHours(10, 0, 0, 0);
  const weekday = [
    "SUNDAY",
    "MONDAY",
    "TUESDAY",
    "WEDNESDAY",
    "THURSDAY",
    "FRIDAY",
    "SATURDAY",
  ][future.getUTCDay()];
  r = await api
    .post("/api/working-hours/me")
    .set(auth(provider))
    .send({ dayOfWeek: weekday, startTime: "09:00", endTime: "18:00" });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  r = await api
    .post("/api/services")
    .set(auth(provider))
    .send({ title: "Consultation", price: 50000, durationMinutes: 30 });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const serviceId = r.body.id;
  const booking = { providerId, serviceId, startAt: future.toISOString() };
  let appointmentId;
  await t.test("concurrent requests cannot double-book", async () => {
    const responses = await Promise.all(
      [1, 2].map(() =>
        api.post("/api/appointments").set(auth(customer)).send(booking),
      ),
    );
    assert.deepEqual(responses.map((r) => r.status).sort(), [201, 400]);
    appointmentId = responses.find((r) => r.status === 201).body.id;
  });
  await t.test("slot endpoint excludes booked interval", async () => {
    const result = await api
      .get(`/api/appointments/providers/${providerId}/available-slots`)
      .query({ serviceId, date: future.toISOString().slice(0, 10) });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.ok(!result.body.slots.includes(future.toISOString()));
  });
  await t.test("past booking is rejected", async () => {
    const past = new Date(future);
    past.setUTCDate(past.getUTCDate() - 14);
    assert.equal(
      (
        await api
          .post("/api/appointments")
          .set(auth(customer))
          .send({ ...booking, startAt: past.toISOString() })
      ).status,
      400,
    );
  });
  await t.test(
    "client cannot approve; future appointment cannot complete",
    async () => {
      assert.equal(
        (
          await api
            .patch(`/api/appointments/${appointmentId}/approve`)
            .set(auth(customer))
        ).status,
        403,
      );
      assert.equal(
        (
          await api
            .patch(`/api/appointments/${appointmentId}/approve`)
            .set(auth(provider))
        ).status,
        200,
      );
      assert.equal(
        (
          await api
            .patch(`/api/appointments/${appointmentId}/complete`)
            .set(auth(provider))
        ).status,
        400,
      );
    },
  );
  await t.test("cancellation is terminal and releases slot", async () => {
    assert.equal(
      (
        await api
          .patch(`/api/appointments/${appointmentId}/cancel`)
          .set(auth(customer))
          .send({ reason: "Changed plans" })
      ).status,
      200,
    );
    assert.equal(
      (
        await api
          .patch(`/api/appointments/${appointmentId}/approve`)
          .set(auth(provider))
      ).status,
      400,
    );
    assert.equal(
      (await api.post("/api/appointments").set(auth(customer)).send(booking))
        .status,
      201,
    );
  });
  await t.test(
    "demoted admin loses permission with the old token",
    async () => {
      await ds.query(`UPDATE users SET role = 'CLIENT' WHERE id = $1`, [
        admin.user.id,
      ]);
      assert.equal(
        (
          await api
            .patch(`/api/providers/${providerId}/verify`)
            .set(auth(admin))
        ).status,
        403,
      );
    },
  );
});
