import { describe, expect, it, vi } from 'vitest';
import { installProbe } from '../src/dev/faultShim';

const AI = 'https://firebasevertexai.googleapis.com/v1beta/projects/my-proj/models/m:generateContent?key=SECRET';
const OTHER = 'https://content-firebaseappcheck.googleapis.com/v1/projects/my-proj/apps/1:2:web:3:exchangeDebugToken';

function setup() {
  const real = vi.fn(async () => new Response('ok', { status: 200 }));
  const target = { fetch: real as unknown as typeof fetch };
  const probe = installProbe(target);
  return { target, probe, real };
}

describe('installProbe', () => {
  it('passes requests through and logs host and path only', async () => {
    const { target, probe } = setup();
    expect((await target.fetch(AI, { method: 'post' })).status).toBe(200);
    expect(probe.log).toHaveLength(1);
    expect(probe.log[0]).toMatchObject({ method: 'POST', host: 'firebasevertexai.googleapis.com', path: '/v1beta/projects/<id>/models/m:generateContent', status: 200, injected: false });
    expect(JSON.stringify(probe.log)).not.toMatch(/SECRET|my-proj/);
  });

  it('injects 429 and 503 for the AI endpoint only', async () => {
    const { target, probe, real } = setup();
    probe.fault = '429';
    const res = await target.fetch(AI);
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ error: { code: 429, status: 'RESOURCE_EXHAUSTED' } });
    probe.fault = '503';
    expect((await target.fetch(AI)).status).toBe(503);
    expect(real).not.toHaveBeenCalled();

    expect((await target.fetch(OTHER)).status).toBe(200);
    expect(real).toHaveBeenCalledTimes(1);
    expect(probe.log.map((e) => e.injected)).toEqual([true, true, false]);
    expect(probe.log[2]?.path).toBe('/v1/projects/<id>/apps/<id>:exchangeDebugToken');
  });

  it('injects a network error and logs it', async () => {
    const { target, probe } = setup();
    probe.fault = 'network';
    await expect(target.fetch(AI)).rejects.toThrow(TypeError);
    expect(probe.log[0]).toMatchObject({ status: 'network-error', injected: true });
  });

  it('logs real failures too', async () => {
    const real = vi.fn(async () => { throw new TypeError('offline'); });
    const target = { fetch: real as unknown as typeof fetch };
    const probe = installProbe(target);
    await expect(target.fetch(OTHER)).rejects.toThrow('offline');
    expect(probe.log[0]).toMatchObject({ status: 'network-error', injected: false });
  });
});
