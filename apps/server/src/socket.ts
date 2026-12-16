import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { ClientToServerEvents, Fail, ServerToClientEvents } from '@maru/shared';
import { MAX_FILE, type Store, type StoredMaru, type User } from './store.ts';

// Payloads come from the network: the event types say what a well-behaved client sends, not what arrives.
// So every field is read defensively (`d?.x`, clean(), typeof checks) whatever its declared type.
const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const reply = <T,>(ack: ((v: T | Fail) => void) | undefined, v: T | Fail) => {
  if (typeof ack === 'function') ack(v);
};

type Events = ClientToServerEvents;

// Socket.IO events: sign-in, marus and channels, chat, voice rooms and WebRTC signaling.
// leaveGraceMs: how long a user may be fully disconnected (e.g. a page refresh) before they leave all their marus.
export function attachSocket(server: HttpServer, store: Store, { leaveGraceMs }: { leaveGraceMs: number }) {
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(server, { maxHttpBufferSize: MAX_FILE + 64 * 1024 });

  // shortcut: every change re-sends each user their whole visible state; fine for small groups, diff it if it gets heavy.
  const sync = () => {
    for (const u of store.users.values()) {
      if (!u.sockets.size) continue;
      const st = store.stateFor(u.id);
      u.sockets.forEach((s) => s.emit('state', st));
    }
  };

  io.on('connection', (socket) => {
    let user: User | null = null;
    // Handlers below run only after `hello`, and get the signed-in user.
    const on = <E extends Exclude<keyof Events, 'hello'>>(ev: E, fn: (u: User, ...args: Parameters<Events[E]>) => void) => {
      const handler = (...args: Parameters<Events[E]>) => {
        if (user) fn(user, ...args);
      };
      socket.on(ev, handler as never);
    };
    const member = (m: StoredMaru | undefined, u: User): m is StoredMaru => !!m?.members.has(u.id);
    const leaveVoice = () => {
      const room = store.roomOf(socket.id);
      if (room) room.people = room.people.filter((p) => p.sid !== socket.id);
      return !!room;
    };

    // The token is a per-tab secret; the userId is public (other members see it), so it can't be used to sign in.
    socket.on('hello', (d, ack) => {
      if (user) return;
      const name = clean(d?.name, 20);
      if (!name) return reply(ack, { error: '닉네임을 입력해주세요' });
      const u = store.userByToken(d?.token) ?? store.createUser();
      user = u;
      // The token belongs to one tab, so a new connection with it means the tab reconnected: its older connections are dead.
      // A phone back from the background reconnects before the server notices its old connection dropped (~45s ping
      // timeout); without this, that ghost stays in the voice room and the user shows up twice once they rejoin.
      for (const old of u.sockets) old.disconnect(true);
      clearTimeout(u.leaveTimer);
      u.name = name;
      u.sockets.add(socket);
      reply(ack, { token: u.token, userId: u.id, state: store.stateFor(u.id), messages: store.messagesOf(store.marusOf(u.id)) });
      sync();
    });

    on('maru:create', (u, d, ack) => {
      const name = clean(d?.name, 30);
      if (!name) return reply(ack, { error: '마루 이름을 입력해주세요' });
      const m = store.createMaru(name, u.id);
      sync();
      reply(ack, { maruId: m.id, messages: store.messagesOf([m]) });
    });

    on('maru:join', (u, d, ack) => {
      const m = store.maruByInvite(d?.invite);
      if (!m) return reply(ack, { error: '초대 링크가 올바르지 않거나, 이미 사라진 마루예요' });
      m.members.add(u.id);
      sync();
      reply(ack, { maruId: m.id, messages: store.messagesOf([m]) });
    });

    on('text:create', (u, d, ack) => {
      const m = store.getMaru(d?.maruId);
      const name = clean(d?.name, 30).replace(/\s+/g, '-');
      if (!member(m, u)) return reply(ack, { error: '참여 중인 마루가 아니에요' });
      if (!name) return reply(ack, { error: '이름을 입력해주세요' });
      const c = store.addText(m, name);
      sync();
      reply(ack, { channelId: c.id });
    });

    on('voice:create', (u, d, ack) => {
      const m = store.getMaru(d?.maruId);
      const name = clean(d?.name, 30);
      if (!member(m, u)) return reply(ack, { error: '참여 중인 마루가 아니에요' });
      if (!name) return reply(ack, { error: '이름을 입력해주세요' });
      store.addVoice(m, name);
      sync();
      reply(ack, { ok: true });
    });

    on('message:send', (u, d, ack) => {
      const channelId = d?.channelId;
      const m = store.maruOfText(channelId);
      if (!member(m, u)) return reply(ack, { error: '참여 중인 채널이 아니에요' });
      const text = clean(d?.text, 2000);
      const file = d?.file;
      // Socket.IO delivers binary attachments to Node as Buffers.
      if (file && (!Buffer.isBuffer(file.data) || file.data.length > MAX_FILE)) return reply(ack, { error: '파일은 10MB까지 올릴 수 있어요' });
      if (!text && !file) return reply(ack, { error: '빈 메시지예요' });
      const message = store.addMessage(channelId, u.id, text, file && { name: clean(file.name, 120) || 'file', data: file.data as Buffer });
      for (const uid of m.members) store.users.get(uid)?.sockets.forEach((s) => s.emit('message', { channelId, message }));
      reply(ack, { ok: true });
    });

    on('voice:join', (u, d, ack) => {
      const roomId = d?.roomId;
      const m = store.maruOfRoom(roomId);
      if (!member(m, u)) return reply(ack, { error: '참여 중인 마루의 방이 아니에요' });
      const room = m.voices.find((v) => v.id === roomId)!;
      leaveVoice();
      const peers = room.people.map((p) => p.sid);
      room.people.push({ sid: socket.id, userId: u.id, muted: false, deafened: false, speaking: false, sharing: false });
      sync();
      reply(ack, { peers });
    });

    on('voice:leave', () => leaveVoice() && sync());

    on('voice:update', (_u, patch) => {
      const me = store.roomOf(socket.id)?.people.find((p) => p.sid === socket.id);
      if (!me || !patch) return;
      for (const k of ['muted', 'deafened', 'speaking', 'sharing'] as const) if (typeof patch[k] === 'boolean') me[k] = patch[k];
      sync();
    });

    on('status', (u, d) => {
      u.away = !!d?.away;
      sync();
    });

    // WebRTC signaling relay, only between sockets in the same voice room.
    on('signal', (_u, d) => {
      const to = d?.to;
      if (store.roomOf(socket.id)?.people.some((p) => p.sid === to)) io.to(to).emit('signal', { from: socket.id, data: d.data });
    });

    socket.on('disconnect', () => {
      if (!user) return;
      const u = user;
      leaveVoice();
      u.sockets.delete(socket);
      // Closing the browser leaves every maru; the grace period keeps a page refresh from doing so.
      if (!u.sockets.size) {
        u.leaveTimer = setTimeout(() => {
          store.removeUser(u);
          sync();
        }, leaveGraceMs);
      }
      sync();
    });
  });

  return io;
}
