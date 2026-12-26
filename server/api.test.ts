import { afterAll, describe, expect, it } from 'vitest';
import { quoteSchema, type Quote } from '../shared/domain.js';
import { buildApp } from './app.js';

const app = await buildApp({ serveStatic: false, sessionSecret: 'regression-test-session-secret-32', setupToken: 'setup-test-token' });
afterAll(() => app.close());

const cookieFrom = (header: string | string[] | undefined) => String(Array.isArray(header) ? header[0] : header).split(';')[0];

describe('API contract', () => {
  it('rejects incomplete quote payloads', () => expect(quoteSchema.safeParse({ id: 'bad' }).success).toBe(false));

  it('reports whether setup is protected by a token', async () => {
    const status = await app.inject({ method: 'GET', url: '/api/setup/status' });
    expect(status.json()).toMatchObject({ setupTokenRequired: true });
  });

  it('authenticates dotted-email sessions and allocates collision-safe estimate numbers', async () => {
    const credentials = { email: 'field.owner@example.co.uk', password: 'secure-password', setupToken: 'setup-test-token' };
    const setup = await app.inject({ method: 'POST', url: '/api/setup', payload: credentials });
    expect(setup.statusCode).toBe(200);
    const setupCookie = cookieFrom(setup.headers['set-cookie']);
    expect(setupCookie).toMatch(/^knalet_session=/);

    const setupSession = await app.inject({ method: 'GET', url: '/api/session', headers: { cookie: setupCookie } });
    expect(setupSession.statusCode).toBe(200);
    expect(setupSession.json()).toEqual({ authenticated: true });
    expect((await app.inject({ method: 'GET', url: '/api/settings', headers: { cookie: setupCookie } })).statusCode).toBe(200);
    const backup = await app.inject({ method: 'GET', url: '/api/backup', headers: { cookie: setupCookie } });
    expect(backup.headers['content-disposition']).toBe('attachment; filename="knalet-backup.json"');
    expect(backup.json().settings).toMatchObject({ companyName: 'Knalet Exterior Systems', email: 'quotes@knalet.example' });

    await app.inject({ method: 'POST', url: '/api/logout', headers: { cookie: setupCookie } });
    expect((await app.inject({ method: 'GET', url: '/api/session' })).statusCode).toBe(401);

    const login = await app.inject({ method: 'POST', url: '/api/login', payload: credentials });
    expect(login.statusCode).toBe(200);
    const loginCookie = cookieFrom(login.headers['set-cookie']);
    expect((await app.inject({ method: 'GET', url: '/api/session', headers: { cookie: loginCookie } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/settings', headers: { cookie: loginCookie } })).statusCode).toBe(200);

    const firstNumber = await app.inject({ method: 'POST', url: '/api/quotes/number', headers: { cookie: loginCookie } });
    const secondNumber = await app.inject({ method: 'POST', url: '/api/quotes/number', headers: { cookie: loginCookie } });
    expect(Number(secondNumber.json().number)).toBe(Number(firstNumber.json().number) + 1);

    const now = new Date().toISOString();
    const quote = (id: string): Quote => ({
      id, number: firstNumber.json().number, customer: { name: 'Number test', phone: '', email: '', address: '', city: '', state: '', zip: '' },
      language: 'en', status: 'pending', scheduledFor: null, createdAt: now, updatedAt: now, version: 0,
      edges: [], downspouts: [], materials: [], extras: [], notes: '', terms: '', discount: 0, taxRate: 0, depositRate: .35
    });
    const save = (value: Quote) => app.inject({ method: 'PUT', url: `/api/quotes/${value.id}`, headers: { cookie: loginCookie }, payload: value });
    const firstSave = await save(quote(crypto.randomUUID()));
    expect(firstSave.statusCode).toBe(200);
    const duplicateSave = await save(quote(crypto.randomUUID()));
    expect(duplicateSave.statusCode).toBe(200);
    expect(duplicateSave.json().number).not.toBe(firstSave.json().number);

    const concurrentNumber = secondNumber.json().number;
    const concurrentQuote = () => ({ ...quote(crypto.randomUUID()), number: concurrentNumber });
    const [concurrentA, concurrentB] = await Promise.all([
      save(concurrentQuote()),
      save(concurrentQuote())
    ]);
    expect(concurrentA.statusCode).toBe(200);
    expect(concurrentB.statusCode).toBe(200);
    expect(concurrentA.json().number).not.toBe(concurrentB.json().number);
  });
});
