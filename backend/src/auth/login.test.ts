import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../app.js';
import { pool } from '../db/pool.js';

interface RegisteredCustomer {
  id: number;
  name: string;
  email: string;
  role: string;
}

async function resetUsersTable(): Promise<void> {
  await pool.query('TRUNCATE TABLE users RESTART IDENTITY CASCADE');
}

async function registerCustomer(
  app: ReturnType<typeof createApp>,
  overrides: Partial<{ name: string; email: string; password: string }> = {}
): Promise<RegisteredCustomer> {
  const response = await request(app)
    .post('/api/auth/register')
    .send({
      name: overrides.name ?? 'Test Customer',
      email: overrides.email ?? 'customer@example.com',
      password: overrides.password ?? 'password123',
    });

  expect(response.status).toBe(201);
  return response.body.user as RegisteredCustomer;
}

describe('POST /api/auth/login — login & JWT authentication', () => {
  const app = createApp();
  const jwtSecret = process.env.JWT_SECRET ?? 'test-jwt-secret-for-vitest-only';

  beforeEach(async () => {
    await resetUsersTable();
  });

  afterAll(async () => {
    await pool.end();
  });

  it('logs in a registered customer with valid credentials, returns HTTP 200, signed JWT (1h expiry), and safe user details', async () => {
    const registeredUser = await registerCustomer(app);

    const response = await request(app).post('/api/auth/login').send({
      email: 'customer@example.com',
      password: 'password123',
    });

    expect(response.status).toBe(200);
    expect(typeof response.body.token).toBe('string');
    expect(response.body.user).toEqual({
      id: registeredUser.id,
      name: 'Test Customer',
      email: 'customer@example.com',
      role: 'CUSTOMER',
    });
    expect(response.body.user).not.toHaveProperty('password');
    expect(response.body.user).not.toHaveProperty('password_hash');

    const decoded = jwt.verify(response.body.token, jwtSecret) as jwt.JwtPayload & {
      userId?: number;
      role?: string;
    };
    const tokenUserId = decoded.userId ?? Number(decoded.sub);
    expect(tokenUserId).toBe(registeredUser.id);
    expect(decoded.role).toBe('CUSTOMER');
    expect(typeof decoded.iat).toBe('number');
    expect(typeof decoded.exp).toBe('number');
    expect((decoded.exp as number) - (decoded.iat as number)).toBe(3600);
  });

  it('normalizes email by trimming whitespace and converting to lowercase during login', async () => {
    await registerCustomer(app, { email: 'customer@example.com', password: 'password123' });

    const response = await request(app).post('/api/auth/login').send({
      email: '  CUSTOMER@Example.COM  ',
      password: 'password123',
    });

    expect(response.status).toBe(200);
    expect(typeof response.body.token).toBe('string');
    expect(response.body.user.email).toBe('customer@example.com');
  });

  it('returns HTTP 401 with the same generic error message for incorrect password and unregistered email', async () => {
    await registerCustomer(app, { email: 'customer@example.com', password: 'password123' });

    const wrongPasswordResponse = await request(app).post('/api/auth/login').send({
      email: 'customer@example.com',
      password: 'wrong-password',
    });

    const unregisteredEmailResponse = await request(app).post('/api/auth/login').send({
      email: 'unknown@example.com',
      password: 'password123',
    });

    expect(wrongPasswordResponse.status).toBe(401);
    expect(unregisteredEmailResponse.status).toBe(401);
    expect(typeof wrongPasswordResponse.body.message).toBe('string');
    expect(wrongPasswordResponse.body.message.length).toBeGreaterThan(0);
    expect(unregisteredEmailResponse.body.message).toBe(wrongPasswordResponse.body.message);
  });

  it('returns HTTP 400 for missing or invalid login credentials', async () => {
    const invalidPayloads = [
      {},
      { email: 'customer@example.com' },
      { password: 'password123' },
      { email: '   ', password: 'password123' },
      { email: 'not-an-email', password: 'password123' },
      { email: 'customer@example.com', password: '' },
    ];

    for (const payload of invalidPayloads) {
      const response = await request(app).post('/api/auth/login').send(payload);
      expect(response.status).toBe(400);
      expect(typeof response.body.message).toBe('string');
      expect(response.body.message.length).toBeGreaterThan(0);
    }
  });
});
