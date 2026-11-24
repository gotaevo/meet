import { NextRequest, NextResponse } from 'next/server';
import { fail, readJson, str, withUser } from '@/lib/auth/api';
import { decideKnock, listPending } from '@/lib/lobby';

export const runtime = 'nodejs';

const validRoom = (room: string) => /^[\w-]{1,64}$/.test(room);

/** Who is waiting to join this room (team members only). */
export async function GET(req: NextRequest) {
  return withUser(req, async () => {
    const room = req.nextUrl.searchParams.get('roomName') ?? '';
    if (!validRoom(room)) return fail('Sala inválida.');
    const pending = await listPending(room);
    return NextResponse.json({ pending: pending.map(({ id, name, createdAt }) => ({ id, name, createdAt })) });
  });
}

/** Admit or decline someone (team members only). */
export async function POST(req: NextRequest) {
  return withUser(req, async (me) => {
    const body = await readJson<{ roomName: string; id: string; admit: boolean }>(req);
    const room = str(body.roomName);
    if (!validRoom(room)) return fail('Sala inválida.');
    const knock = await decideKnock(room, str(body.id), body.admit === true, me.name);
    if (!knock) return fail('Esse pedido expirou.', 404);
    return NextResponse.json({ status: knock.status });
  });
}
