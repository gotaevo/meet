import { DataPacket_Kind, RoomServiceClient } from 'livekit-server-sdk';
import { getKV } from './auth/store';
import { b64url } from './auth/tokens';

/**
 * Waiting room ("pedir para entrar"), like Google Meet: a guest with the invite
 * link knocks; a team member in the call admits or declines.
 * Requests live in the account store and expire on their own.
 */
export type KnockStatus = 'pending' | 'admitted' | 'denied';

export interface Knock {
  id: string;
  name: string;
  status: KnockStatus;
  createdAt: number;
  decidedBy?: string;
}

export const KNOCK_TTL = 10 * 60; // a request waits up to 10 minutes
export const LOBBY_TOPIC = 'taevo-lobby';
/** Team members join the call with identities that start with this. */
export const MEMBER_IDENTITY_PREFIX = 'm_';

const knockKey = (room: string, id: string) => `knock:${room}:${id}`;
const roomSetKey = (room: string) => `knocks:${room}`;

export async function createKnock(room: string, name: string) {
  const kv = getKV();
  const knock: Knock = {
    id: b64url(crypto.getRandomValues(new Uint8Array(16))),
    name: name.trim().slice(0, 64),
    status: 'pending',
    createdAt: Date.now(),
  };
  await kv.set(knockKey(room, knock.id), JSON.stringify(knock), { ex: KNOCK_TTL });
  await kv.sadd(roomSetKey(room), knock.id);
  await kv.expire(roomSetKey(room), KNOCK_TTL);
  // team members get the name (to admit/decline); everyone else just hears the sound
  await notifyRoom(room, { type: 'knock', id: knock.id, name: knock.name }, { type: 'knock-sound' });
  return knock;
}

export async function getKnock(room: string, id: string): Promise<Knock | null> {
  if (!/^[\w-]{10,40}$/.test(id)) return null;
  const raw = await getKV().get(knockKey(room, id));
  return raw ? (JSON.parse(raw) as Knock) : null;
}

export async function listPending(room: string) {
  const ids = await getKV().smembers(roomSetKey(room));
  const knocks = await Promise.all(ids.map((id) => getKnock(room, id)));
  return knocks
    .filter((k): k is Knock => !!k && k.status === 'pending')
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function decideKnock(room: string, id: string, admit: boolean, by: string) {
  const knock = await getKnock(room, id);
  if (!knock || knock.status !== 'pending') return knock;
  const kv = getKV();
  const decided: Knock = { ...knock, status: admit ? 'admitted' : 'denied', decidedBy: by };
  // keep the answer around for a few minutes so the guest's next poll sees it
  await kv.set(knockKey(room, id), JSON.stringify(decided), { ex: 5 * 60 });
  await kv.srem(roomSetKey(room), id);
  await notifyRoom(room, { type: 'resolved', id, admitted: admit, by });
  return decided;
}

/** The guest gave up waiting. */
export async function cancelKnock(room: string, id: string) {
  const kv = getKV();
  await kv.del(knockKey(room, id));
  await kv.srem(roomSetKey(room), id);
  await notifyRoom(room, { type: 'resolved', id, admitted: false });
}

/**
 * Tells everyone in the call right away (LiveKit data message). If nobody is in
 * the room yet this fails quietly: members also load pending requests when they join.
 */
async function notifyRoom(
  room: string,
  message: Record<string, unknown>,
  /** optional message for the other (non-team) participants */
  othersMessage?: Record<string, unknown>,
) {
  const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) return;
  try {
    const host = new URL(LIVEKIT_URL);
    host.protocol = host.protocol === 'ws:' ? 'http:' : 'https:';
    const client = new RoomServiceClient(host.origin, LIVEKIT_API_KEY, LIVEKIT_API_SECRET);
    // only team members see who is waiting (not the other guests)
    const everyone = (await client.listParticipants(room)).map((p) => p.identity);
    const members = everyone.filter((id) => id.startsWith(MEMBER_IDENTITY_PREFIX));
    const others = everyone.filter((id) => !id.startsWith(MEMBER_IDENTITY_PREFIX));
    const send = (msg: Record<string, unknown>, to: string[]) =>
      to.length === 0
        ? Promise.resolve()
        : client.sendData(room, new TextEncoder().encode(JSON.stringify(msg)), DataPacket_Kind.RELIABLE, {
            topic: LOBBY_TOPIC,
            destinationIdentities: to,
          });
    await Promise.all([send(message, members), othersMessage ? send(othersMessage, others) : Promise.resolve()]);
  } catch {
    // room not created yet (nobody inside) — fine
  }
}
