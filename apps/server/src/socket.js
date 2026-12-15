import { Server } from 'socket.io';
import { MAX_FILE } from './store.js';

const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const reply = (ack, v) => typeof ack === 'function' && ack(v);

// Socket.IO events: sign-in, marus and channels, chat, voice rooms and WebRTC signaling.
// leaveGraceMs: how long a user may be fully disconnected (e.g. a page refresh) before they leave all their marus.
export function attachSocket(server, store, { leaveGraceMs }) {
  const io = new Server(server, { maxHttpBufferSize: MAX_FILE + 64 * 1024 });

  // shortcut: every change re-sends each user their whole visible state; fine for small groups, diff it if it gets heavy.
  const sync = () => {
    for (const u of store.users.values()) {
      if (!u.sockets.size) continue;
      const st = store.stateFor(u.id);
      u.sockets.forEach((s) => s.emit('state', st));
    }
  };

  io.on('connection', (socket) => {
    let user = null;
    const on = (ev, fn) => socket.on(ev, (...args) => user && fn(...args));
    const member = (m) => m?.members.has(user.id);
    const leaveVoice = () => {
      const room = store.roomOf(socket.id);
      if (room) room.people = room.people.filter((p) => p.sid !== socket.id);
      return !!room;
    };

    // The token is a per-tab secret; the userId is public (other members see it), so it can't be used to sign in.
    socket.on('hello', ({ token, name } = {}, ack) => {
      if (user) return;
      name = clean(name, 20);
      if (!name) return reply(ack, { error: '닉네임을 입력해주세요' });
      user = store.userByToken(token) ?? store.createUser();
      clearTimeout(user.leaveTimer);
      user.name = name;
      user.sockets.add(socket);
      reply(ack, { token: user.token, userId: user.id, state: store.stateFor(user.id), messages: store.messagesOf(store.marusOf(user.id)) });
      sync();
    });

    on('maru:create', ({ name } = {}, ack) => {
      name = clean(name, 30);
      if (!name) return reply(ack, { error: '마루 이름을 입력해주세요' });
      const m = store.createMaru(name, user.id);
      sync();
      reply(ack, { maruId: m.id, messages: store.messagesOf([m]) });
    });

    on('maru:join', ({ invite } = {}, ack) => {
      const m = store.maruByInvite(invite);
      if (!m) return reply(ack, { error: '초대 링크가 올바르지 않거나, 이미 사라진 마루예요' });
      m.members.add(user.id);
      sync();
      reply(ack, { maruId: m.id, messages: store.messagesOf([m]) });
    });

    on('text:create', ({ maruId, name } = {}, ack) => {
      const m = store.getMaru(maruId);
      name = clean(name, 30).replace(/\s+/g, '-');
      if (!member(m)) return reply(ack, { error: '참여 중인 마루가 아니에요' });
      if (!name) return reply(ack, { error: '이름을 입력해주세요' });
      const c = store.addText(m, name);
      sync();
      reply(ack, { channelId: c.id });
    });

    on('voice:create', ({ maruId, name } = {}, ack) => {
      const m = store.getMaru(maruId);
      name = clean(name, 30);
      if (!member(m)) return reply(ack, { error: '참여 중인 마루가 아니에요' });
      if (!name) return reply(ack, { error: '이름을 입력해주세요' });
      store.addVoice(m, name);
      sync();
      reply(ack, { ok: true });
    });

    on('message:send', ({ channelId, text, file } = {}, ack) => {
      const m = store.maruOfText(channelId);
      if (!member(m)) return reply(ack, { error: '참여 중인 채널이 아니에요' });
      text = clean(text, 2000);
      if (file && (!Buffer.isBuffer(file.data) || file.data.length > MAX_FILE)) return reply(ack, { error: '파일은 10MB까지 올릴 수 있어요' });
      if (!text && !file) return reply(ack, { error: '빈 메시지예요' });
      const message = store.addMessage(channelId, user.id, text, file && { name: clean(file.name, 120) || 'file', data: file.data });
      for (const uid of m.members) store.users.get(uid)?.sockets.forEach((s) => s.emit('message', { channelId, message }));
      reply(ack, { ok: true });
    });

    on('voice:join', ({ roomId } = {}, ack) => {
      const m = store.maruOfRoom(roomId);
      if (!member(m)) return reply(ack, { error: '참여 중인 마루의 방이 아니에요' });
      const room = m.voices.find((v) => v.id === roomId);
      leaveVoice();
      const peers = room.people.map((p) => p.sid);
      room.people.push({ sid: socket.id, userId: user.id, muted: false, deafened: false, speaking: false, sharing: false });
      sync();
      reply(ack, { peers });
    });

    on('voice:leave', () => leaveVoice() && sync());

    on('voice:update', (patch = {}) => {
      const me = store.roomOf(socket.id)?.people.find((p) => p.sid === socket.id);
      if (!me) return;
      for (const k of ['muted', 'deafened', 'speaking', 'sharing']) if (typeof patch[k] === 'boolean') me[k] = patch[k];
      sync();
    });

    on('status', ({ away } = {}) => {
      user.away = !!away;
      sync();
    });

    // WebRTC signaling relay, only between sockets in the same voice room.
    on('signal', ({ to, data } = {}) => {
      if (store.roomOf(socket.id)?.people.some((p) => p.sid === to)) io.to(to).emit('signal', { from: socket.id, data });
    });

    socket.on('disconnect', () => {
      if (!user) return;
      leaveVoice();
      user.sockets.delete(socket);
      // Closing the browser leaves every maru; the grace period keeps a page refresh from doing so.
      if (!user.sockets.size) {
        const u = user;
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
