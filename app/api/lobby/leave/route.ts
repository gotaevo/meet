import { NextRequest, NextResponse } from 'next/server';
import { cancelKnock, getKnock } from '@/lib/lobby';

export const runtime = 'nodejs';

/** Called by navigator.sendBeacon when a waiting guest closes the tab. */
export async function POST(req: NextRequest) {
  const room = req.nextUrl.searchParams.get('roomName') ?? '';
  const id = req.nextUrl.searchParams.get('id') ?? '';
  if (/^[\w-]{1,64}$/.test(room) && (await getKnock(room, id))?.status === 'pending') {
    await cancelKnock(room, id);
  }
  return NextResponse.json({ ok: true });
}
