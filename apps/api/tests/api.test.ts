import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

describe('Express API Security & Health Endpoints', () => {
  const app = createApp();

  it('GET /health returns 200 ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('scoresaathi-api');
  });

  it('blocks unauthenticated access to protected routes', async () => {
    const protectedEndpoints = [
      '/api/users/me',
      '/api/reports',
      '/api/accounts',
      '/api/plans',
      '/api/comparisons',
      '/api/disputes',
      '/api/notifications',
    ];
    for (const ep of protectedEndpoints) {
      const res = await request(app).get(ep);
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    }
  });

  it('validates registration payload with Zod', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'A',
      email: 'bad-email',
      password: 'weak',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns clean 404 for unknown API paths', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
  });
});
