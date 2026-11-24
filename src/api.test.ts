import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./offline', () => ({
  cacheGet: vi.fn(),
  cachePut: vi.fn(),
  enqueueQuote: vi.fn(),
  queueCount: vi.fn()
}));

import { api } from './api';

describe('browser API requests', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('does not advertise an empty JSON body for number reservation or deletion', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ number: '1001' }) })
      .mockResolvedValueOnce({ ok: true, status: 204 });
    vi.stubGlobal('fetch', fetchMock);

    await api.reserveQuoteNumber();
    await api.deleteQuote(crypto.randomUUID());

    for (const [, init] of fetchMock.mock.calls) {
      expect(init.headers).not.toHaveProperty('content-type');
    }
  });

  it('sets JSON content type when a request has a JSON body', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
    vi.stubGlobal('fetch', fetchMock);

    await api.login('owner@example.com', 'password');

    expect(fetchMock.mock.calls[0][1].headers).toMatchObject({ 'content-type': 'application/json' });
  });
});
