import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import staticPlugin from '@fastify/static';
import argon2 from 'argon2';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { migrate, repo } from './db.js';
import { quoteSchema, settingsSchema } from '../shared/domain.js';
import { quotePdf } from './pdf.js';

const sessionCookie = 'knalet_session';

type BuildOptions = {
  logger?: boolean;
  serveStatic?: boolean;
  sessionSecret?: string;
  setupToken?: string;
};

export const issueSessionToken = (email: string, secret: string) =>
  `${email}.${createHmac('sha256', secret).update(email).digest('hex')}`;

export function verifySessionToken(raw: string | undefined, secret: string) {
  if (!raw) return false;
  const separator = raw.lastIndexOf('.');
  if (separator <= 0 || separator === raw.length - 1) return false;
  const email = raw.slice(0, separator);
  const signature = raw.slice(separator + 1);
  const expected = createHmac('sha256', secret).update(email).digest('hex');
  return signature.length === expected.length && timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

export async function buildApp(options: BuildOptions = {}) {
  const app = Fastify({ logger: options.logger ?? false, bodyLimit: 12_000_000 });
  const secret = options.sessionSecret ?? process.env.SESSION_SECRET ?? 'development-secret-change-this-now';
  const requiredSetupToken = options.setupToken ?? process.env.SETUP_TOKEN;

  await app.register(cookie);
  await app.register(cors, { origin: true, credentials: true });

  app.addHook('preHandler', async (request, reply) => {
    const publicRoutes = ['/api/health', '/api/setup/status', '/api/setup', '/api/login'];
    const isProtectedApi = request.url.startsWith('/api/') && !publicRoutes.includes(request.url.split('?')[0]);
    if (isProtectedApi && !verifySessionToken(request.cookies[sessionCookie], secret)) return reply.code(401).send({ error: 'Unauthorized' });
  });

  app.get('/api/health', () => ({ ok: true, database: process.env.DATABASE_URL ? 'postgres' : 'memory' }));
  app.get('/api/setup/status', async () => ({ configured: await repo.setupStatus(), setupTokenRequired: Boolean(requiredSetupToken) }));
  app.post('/api/setup', async (request, reply) => {
    const body = request.body as any;
    if (await repo.setupStatus()) return reply.code(409).send({ error: 'Already configured' });
    if (requiredSetupToken && body.setupToken !== requiredSetupToken) return reply.code(403).send({ error: 'Invalid setup token' });
    if (!body.email || !body.password || body.password.length < 8) return reply.code(400).send({ error: 'Email and 8+ character password required' });
    await repo.createOwner(body.email, await argon2.hash(body.password));
    reply.setCookie(sessionCookie, issueSessionToken(body.email, secret), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30 });
    return { ok: true };
  });
  app.post('/api/login', async (request, reply) => {
    const body = request.body as any;
    const owner = await repo.owner(body.email);
    if (!owner || !await argon2.verify(owner.passwordHash, body.password)) return reply.code(401).send({ error: 'Invalid credentials' });
    reply.setCookie(sessionCookie, issueSessionToken(body.email, secret), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30 });
    return { ok: true };
  });
  app.post('/api/logout', async (_, reply) => { reply.clearCookie(sessionCookie, { path: '/' }); return { ok: true }; });
  app.get('/api/session', () => ({ authenticated: true }));
  app.get('/api/quotes', () => repo.list());
  app.post('/api/quotes/number', async () => ({ number: await repo.reserveQuoteNumber() }));
  app.get('/api/quotes/:id', async (request, reply) => await repo.get((request.params as any).id) ?? reply.code(404).send({ error: 'Not found' }));
  app.put('/api/quotes/:id', async (request, reply) => {
    const parsed = quoteSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
    const existing = await repo.get(parsed.data.id);
    if (existing?.lockedAt) return reply.code(423).send({ error: 'Completed estimates are locked; copy it to make a revision' });
    const base = Number(request.headers['if-match']);
    const result = await repo.save(parsed.data, Number.isFinite(base) ? base : undefined);
    return result.ok ? result.quote : reply.code(409).send({ error: 'Version conflict', serverQuote: result.conflict });
  });
  app.delete('/api/quotes/:id', async (request, reply) => {
    const quote = await repo.get((request.params as any).id);
    if (quote?.lockedAt) return reply.code(409).send({ error: 'Completed quotes are locked' });
    await repo.remove((request.params as any).id);
    return reply.code(204).send();
  });
  app.get('/api/settings', () => repo.settings());
  app.put('/api/settings', async (request, reply) => {
    const parsed = settingsSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
    await repo.saveSettings(parsed.data);
    return parsed.data;
  });
  app.get('/api/quotes/:id/pdf', async (request, reply) => {
    const quote = await repo.get((request.params as any).id);
    if (!quote) return reply.code(404).send();
    const pdf = await quotePdf(quote, await repo.settings());
    return reply.type('application/pdf').header('content-disposition', `attachment; filename="estimate-${quote.number}.pdf"`).send(pdf);
  });
  app.get('/api/backup', async (_, reply) => reply.header('content-disposition', 'attachment; filename="knalet-backup.json"').send(await repo.export()));
  app.post('/api/restore', async (request, reply) => {
    const body = request.body as any;
    const settings = settingsSchema.safeParse(body?.settings);
    const quotes = Array.isArray(body?.quotes) ? body.quotes.map((quote: any) => quoteSchema.safeParse(quote)) : [];
    if (!settings.success || quotes.some((quote: any) => !quote.success)) return reply.code(400).send({ error: 'Invalid backup' });
    await repo.restore({ settings: settings.data, quotes: quotes.map((quote: any) => quote.data) });
    return { ok: true };
  });

  await migrate();
  const web = resolve('dist/web');
  if ((options.serveStatic ?? true) && existsSync(web)) {
    await app.register(staticPlugin, { root: web, wildcard: false });
    app.setNotFoundHandler((request, reply) => request.url.startsWith('/api/') ? reply.code(404).send({ error: 'Not found' }) : reply.sendFile('index.html'));
  }
  return app;
}
