import { NextRequest, NextResponse } from 'next/server';
import { fail, readJson, str } from '@/lib/auth/api';
import { createAdmission, isValidInvite } from '@/lib/auth/tokens';
import { cancelKnock, createKnock, getKnock } from '@/lib/lobby';

export const runtime = 'nodejs';

const validRoom = (room: string) => /^[\w-]{1,64}$/.test(room);

/** Guest asks to join (needs the room's invite link). */
export async function POST(req: NextRequest) {
  const body = await readJson<{ roomName: string; invite: string; name: string }>(req);
  const room = str(body.roomName);
  const name = str(body.name).trim();
  if (!validRoom(room) || !name || name.length > 64) return fail('Informe seu nome.');
  if (!(await isValidInvite(room, str(body.invite)))) return fail('Convite inválido.', 401);
  const knock = await createKnock(room, name);
  return NextResponse.json({ id: knock.id });
}

/** Guest checks the answer. When admitted, gets the admission proof used to join. */
export async function GET(req: NextRequest) {
  const room = req.nextUrl.searchParams.get('roomName') ?? '';
  const id = req.nextUrl.searchParams.get('id') ?? '';
  if (!validRoom(room)) return fail('Sala inválida.');
  const knock = await getKnock(room, id);
  if (!knock) return NextResponse.json({ status: 'expired' });
  if (knock.status === 'admitted') {
    return NextResponse.json({ status: 'admitted', admission: await createAdmission(room, knock.name) });
  }
  return NextResponse.json({ status: knock.status });
}

/** Guest gives up waiting. */
export async function DELETE(req: NextRequest) {
  const room = req.nextUrl.searchParams.get('roomName') ?? '';
  const id = req.nextUrl.searchParams.get('id') ?? '';
  if (validRoom(room) && (await getKnock(room, id))?.status === 'pending') await cancelKnock(room, id);
  return NextResponse.json({ ok: true });
}
