import { randomUUID } from 'node:crypto';
import type { Socket } from 'socket.io';
import type { ChatMessage, ClientToServerEvents, FileInfo, Maru, MessageMap, ServerToClientEvents, State, TextChannel } from '@maru/shared';

// shortcut: all state lives in memory and resets on restart; swap this module for a DB when persistence matters.

export const MAX_FILE = 10 * 1024 * 1024;
const MAX_HISTORY = 500;
const COLORS = ['#A9C4CC', '#B8C79E', '#CDB6D6', '#C9A27C', '#E3C08D', '#D7A9A0'];
const id = () => randomUUID().slice(0, 8);

export type MaruSocket = Socket<ClientToServerEvents, ServerToClientEvents>;
export type StoredMaru = Omit<Maru, 'members'> & { members: Set<string> };
export interface User {
  id: string;
  token: string; // secret, per tab
  name: string;
  color: string;
  sockets: Set<MaruSocket>;
  away: boolean;
  leaveTimer?: NodeJS.Timeout;
}
export type Store = ReturnType<typeof createStore>;

export function createStore() {
  const marus = new Map<string, StoredMaru>();
  const users = new Map<string, User>();
  const tokens = new Map<string, string>(); // secret session token -> userId
  const messages = new Map<string, ChatMessage[]>(); // textChannelId -> messages
  const files = new Map<string, { name: string; data: Buffer }>();
  let colorIdx = 0;

  const addText = (maru: StoredMaru, name: string, desc = '') => {
    const c: TextChannel = { id: id(), name, desc };
    maru.texts.push(c);
    messages.set(c.id, []);
    return c;
  };
  const addVoice = (maru: StoredMaru, name: string) => maru.voices.push({ id: id(), name, people: [] });
  const deleteMaru = (m: StoredMaru) => {
    for (const c of m.texts) {
      for (const msg of messages.get(c.id) ?? []) if (msg.file) files.delete(msg.file.id);
      messages.delete(c.id);
    }
    marus.delete(m.id);
  };
  const all = () => [...marus.values()];
  const marusOf = (uid: string) => all().filter((m) => m.members.has(uid));

  return {
    users,
    addText,
    addVoice,
    marusOf,
    getMaru: (maruId: unknown) => marus.get(String(maruId)),
    maruByInvite: (invite: unknown) => all().find((m) => m.invite === invite),
    maruOfText: (cid: unknown) => all().find((m) => m.texts.some((c) => c.id === cid)),
    maruOfRoom: (rid: unknown) => all().find((m) => m.voices.some((v) => v.id === rid)),
    roomOf: (sid: string) => all().flatMap((m) => m.voices).find((v) => v.people.some((p) => p.sid === sid)),
    messagesOf: (list: StoredMaru[]): MessageMap => Object.fromEntries(list.flatMap((m) => m.texts.map((c) => [c.id, messages.get(c.id) ?? []]))),

    createMaru(name: string, ownerId: string) {
      const m: StoredMaru = { id: id(), name, invite: randomUUID(), members: new Set([ownerId]), texts: [], voices: [] };
      addText(m, '잡담', '편하게 이야기 나누는 채널이에요');
      addVoice(m, '음성채팅');
      marus.set(m.id, m);
      return m;
    },

    userByToken: (token: unknown) => (typeof token === 'string' ? users.get(tokens.get(token) ?? '') : undefined),
    createUser() {
      const u: User = { id: id(), token: randomUUID(), name: '', color: COLORS[colorIdx++ % COLORS.length], sockets: new Set(), away: false };
      users.set(u.id, u);
      tokens.set(u.token, u.id);
      return u;
    },
    // A user leaving for good: drop them from every maru, deleting marus nobody is left in.
    removeUser(u: User) {
      for (const m of marusOf(u.id)) {
        m.members.delete(u.id);
        if (!m.members.size) deleteMaru(m);
      }
      users.delete(u.id);
      tokens.delete(u.token);
    },

    // channelId must belong to an existing maru (callers check membership first).
    addMessage(channelId: string, userId: string, text: string, file?: { name: string; data: Buffer }) {
      let f: FileInfo | undefined;
      if (file) {
        f = { id: randomUUID(), name: file.name, size: file.data.length };
        files.set(f.id, { name: f.name, data: file.data });
      }
      const message: ChatMessage = { id: id(), userId, text, file: f, at: Date.now() };
      const list = messages.get(channelId)!;
      list.push(message);
      if (list.length > MAX_HISTORY) {
        const old = list.shift();
        if (old?.file) files.delete(old.file.id);
      }
      return message;
    },
    getFile: (fileId: string) => files.get(fileId),

    // What one user may see: their marus and the people in them.
    stateFor(uid: string): State {
      const list = marusOf(uid);
      const ids = new Set([uid, ...list.flatMap((m) => [...m.members])]);
      return {
        marus: list.map((m) => ({ ...m, members: [...m.members] })),
        users: Object.fromEntries(
          [...ids].flatMap((i) => users.get(i) ?? []).map((u) => [
            u.id,
            { id: u.id, name: u.name, color: u.color, status: u.sockets.size ? (u.away ? 'away' : 'online') : 'offline' },
          ]),
        ),
      };
    },
  };
}
