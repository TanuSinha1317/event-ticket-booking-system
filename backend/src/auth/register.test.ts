import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { pool } from '../db/pool.js';

async function resetUsersTableIfPresent(): Promise<void> {
  await pool.query(`
    DO $$
    BEGIN
      IF to_regclass('public.users') IS NOT NULL THEN
        TRUNCATE TABLE users RESTART IDENTITY CASCADE;
      END IF;
    END $$;
  `);
}

describe('POST /api/auth/register — customer registration & secure persistence', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetUsersTableIfPresent();
  });

  afterAll(async () => {
    await pool.end();
  });

  it('registers a new customer, hashes the password with BCrypt, and excludes password fields from the response', async () => {
    const plainPassword = 'password123';

    const response = await request(app).post('/api/auth/register').send({
      name: 'Test Customer',
      email: 'customer@example.com',
      password: plainPassword,
    });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      user: {
        id: expect.any(Number),
        name: 'Test Customer',
        email: 'customer@example.com',
        role: 'CUSTOMER',
      },
    });
    expect(response.body.user).not.toHaveProperty('password');
    expect(response.body.user).not.toHaveProperty('password_hash');

    const dbResult = await pool.query(
      'SELECT id, name, email, password_hash, role, created_at, updated_at FROM users WHERE email = $1',
      ['customer@example.com']
    );

    expect(dbResult.rows).toHaveLength(1);
    const storedUser = dbResult.rows[0];
    expect(storedUser.name).toBe('Test Customer');
    expect(storedUser.email).toBe('customer@example.com');
    expect(storedUser.role).toBe('CUSTOMER');
    expect(storedUser.password_hash).not.toBe(plainPassword);
    expect(storedUser.password_hash).toMatch(/^\$2[aby]\$\d{2}\$.{53}$/);
    expect(storedUser.created_at).toBeInstanceOf(Date);
    expect(storedUser.updated_at).toBeInstanceOf(Date);
  });

  it('normalizes email by trimming whitespace and converting to lowercase before storage', async () => {
    const response = await request(app).post('/api/auth/register').send({
      name: 'Normalized User',
      email: '  User.Name@Example.COM  ',
      password: 'password123',
    });

    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe('user.name@example.com');

    const dbResult = await pool.query('SELECT email FROM users WHERE email = $1', [
      'user.name@example.com',
    ]);
    expect(dbResult.rows).toHaveLength(1);
  });
});
