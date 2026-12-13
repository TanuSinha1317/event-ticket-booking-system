import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { authenticate, requireRole } from './auth.middleware.js';
import { errorHandler } from '../middleware/errorHandler.js';

function createTestAuthApp() {
  const app = express();
  app.use(express.json());

  app.get('/test-protected', authenticate, (req, res) => {
    res.status(200).json({ user: req.user });
  });

  app.get('/test-admin', authenticate, requireRole('ADMIN'), (_req, res) => {
    res.status(200).json({ ok: true });
  });

  app.use(errorHandler);
  return app;
}

describe('Authentication & Authorization middleware', () => {
  const app = createTestAuthApp();
  const jwtSecret = process.env.JWT_SECRET ?? 'test-jwt-secret-for-vitest-only';

  it('rejects requests with a missing Authorization header with HTTP 401', async () => {
    const response = await request(app).get('/test-protected');

    expect(response.status).toBe(401);
    expect(typeof response.body.message).toBe('string');
  });

  it('rejects requests with an invalid JWT with HTTP 401', async () => {
    const response = await request(app)
      .get('/test-protected')
      .set('Authorization', 'Bearer invalid.jwt.token');

    expect(response.status).toBe(401);
    expect(typeof response.body.message).toBe('string');
  });

  it('rejects requests with an expired JWT with HTTP 401', async () => {
    const expiredToken = jwt.sign({ userId: 1, role: 'CUSTOMER' }, jwtSecret, {
      subject: '1',
      expiresIn: -10,
    });

    const response = await request(app)
      .get('/test-protected')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(response.status).toBe(401);
    expect(typeof response.body.message).toBe('string');
  });

  it('accepts requests with a valid JWT and attaches user identity and role', async () => {
    const validToken = jwt.sign({ userId: 42, role: 'CUSTOMER' }, jwtSecret, {
      subject: '42',
      expiresIn: '1h',
    });

    const response = await request(app)
      .get('/test-protected')
      .set('Authorization', `Bearer ${validToken}`);

    expect(response.status).toBe(200);
    expect(response.body.user).toEqual({
      id: 42,
      role: 'CUSTOMER',
    });
  });

  it('rejects CUSTOMER access to admin-only routes with HTTP 403', async () => {
    const customerToken = jwt.sign({ userId: 2, role: 'CUSTOMER' }, jwtSecret, {
      subject: '2',
      expiresIn: '1h',
    });

    const response = await request(app)
      .get('/test-admin')
      .set('Authorization', `Bearer ${customerToken}`);

    expect(response.status).toBe(403);
    expect(typeof response.body.message).toBe('string');
  });

  it('permits ADMIN access to admin-only routes with HTTP 200', async () => {
    const adminToken = jwt.sign({ userId: 1, role: 'ADMIN' }, jwtSecret, {
      subject: '1',
      expiresIn: '1h',
    });

    const response = await request(app)
      .get('/test-admin')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
  });
});
