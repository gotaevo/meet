import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { memoryKV, setKV } from './auth/store';
import { createAdmission, readAdmission } from './auth/tokens';
import { cancelKnock, createKnock, decideKnock, getKnock, listPending } from './lobby';

beforeAll(() => {
  process.env.AUTH_SECRET = 'test-secret-test-secret-test-secret-1234';
  delete process.env.LIVEKIT_URL; // no real LiveKit: notifications are skipped
});
beforeEach(() => setKV(memoryKV()));

describe('admission (let in from the waiting room)', () => {
  it('is valid only for its room and keeps the admitted name', async () => {
    const t = await createAdmission('sala-1', 'Convidada');
    expect(await readAdmission(t, 'sala-1')).toMatchObject({ name: 'Convidada' });
    expect(await readAdmission(t, 'sala-2')).toBeNull();
    expect(await readAdmission(t.slice(0, -2) + 'xx', 'sala-1')).toBeNull();
    expect(await readAdmission(null, 'sala-1')).toBeNull();
  });
  it('expires after 12 hours', async () => {
    const old = await createAdmission('sala-1', 'X', Date.now() - 13 * 3600 * 1000);
    expect(await readAdmission(old, 'sala-1')).toBeNull();
  });
});

describe('waiting room requests', () => {
  it('knock → pending → admitted', async () => {
    const k = await createKnock('sala-1', '  Ana  ');
    expect(k.name).toBe('Ana');
    expect((await listPending('sala-1')).map((p) => p.name)).toEqual(['Ana']);
    expect(await listPending('outra')).toEqual([]);
    await decideKnock('sala-1', k.id, true, 'Klismam');
    expect((await getKnock('sala-1', k.id))?.status).toBe('admitted');
    expect(await listPending('sala-1')).toEqual([]);
  });
  it('declined and cancelled requests leave the list', async () => {
    const a = await createKnock('sala-1', 'A');
    const b = await createKnock('sala-1', 'B');
    await decideKnock('sala-1', a.id, false, 'Klismam');
    expect((await getKnock('sala-1', a.id))?.status).toBe('denied');
    await cancelKnock('sala-1', b.id);
    expect(await getKnock('sala-1', b.id)).toBeNull();
    expect(await listPending('sala-1')).toEqual([]);
  });
  it('a decision cannot be changed afterwards', async () => {
    const k = await createKnock('sala-1', 'A');
    await decideKnock('sala-1', k.id, false, 'X');
    await decideKnock('sala-1', k.id, true, 'Y');
    expect((await getKnock('sala-1', k.id))?.status).toBe('denied');
  });
  it('rejects malformed ids', async () => {
    expect(await getKnock('sala-1', '../../user:x')).toBeNull();
  });
});
