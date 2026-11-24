import { afterAll, describe, expect, it } from 'vitest';
import { quoteSchema } from '../shared/domain.js';
import { buildApp } from './app.js';

const app = await buildApp({ serveStatic: false, sessionSecret: 'regression-test-session-secret-32', setupToken: 'setup-test-token' });
afterAll(() => app.close());

const cookieFrom = (header: string | string[] | undefined) => String(Array.isArray(header) ? header[0] : header).split(';')[0];

describe('API contract', () => {
  it('rejects incomplete quote payloads', () => expect(quoteSchema.safeParse({ id: 'bad' }).success).toBe(false));

  it('authenticates setup and login sessions for an email containing dots', async () => {
    const credentials = { email: 'field.owner@example.co.uk', password: 'secure-password', setupToken: 'setup-test-token' };
    const setup = await app.inject({ method: 'POST', url: '/api/setup', payload: credentials });
    expect(setup.statusCode).toBe(200);
    const setupCookie = cookieFrom(setup.headers['set-cookie']);

    const setupSession = await app.inject({ method: 'GET', url: '/api/session', headers: { cookie: setupCookie } });
    expect(setupSession.statusCode).toBe(200);
    expect(setupSession.json()).toEqual({ authenticated: true });
    expect((await app.inject({ method: 'GET', url: '/api/settings', headers: { cookie: setupCookie } })).statusCode).toBe(200);

    await app.inject({ method: 'POST', url: '/api/logout', headers: { cookie: setupCookie } });
    expect((await app.inject({ method: 'GET', url: '/api/session' })).statusCode).toBe(401);

    const login = await app.inject({ method: 'POST', url: '/api/login', payload: credentials });
    expect(login.statusCode).toBe(200);
    const loginCookie = cookieFrom(login.headers['set-cookie']);
    expect((await app.inject({ method: 'GET', url: '/api/session', headers: { cookie: loginCookie } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/settings', headers: { cookie: loginCookie } })).statusCode).toBe(200);
  });
});
