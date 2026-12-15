import http from 'node:http';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';

const COLORS = ['#A9C4CC', '#B8C79E', '#CDB6D6', '#C9A27C', '#E3C08D', '#D7A9A0'];
const MAX_FILE = 10 * 1024 * 1024;
const MAX_HISTORY = 500;
const DIST = fileURLToPath(new URL('./dist/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const id = () => randomUUID().slice(0, 8);
const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const reply = (ack, v) => typeof ack === 'function' && ack(v);

// Built client for production (`npm run build`), with SPA fallback to index.html.
async function serveStatic(req, res) {
  try {
    const file = path.join(DIST, path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!file.startsWith(DIST)) throw new Error('outside dist');
    const ext = path.extname(file);
    const data = await readFile(ext ? file : path.join(DIST, 'index.html'));
    res.writeHead(200, { 'Content-Type': TYPES[ext || '.html'] ?? 'application/octet-stream' }).end(data);
  } catch {
    res.writeHead(404).end();
  }
}

// leaveGraceMs: how long a user may be fully disconnected (e.g. a page refresh) before they leave all their marus.
export async function start(port = 3000, { dev = false, leaveGraceMs = 10_000 } = {}) {
  // shortcut: all state lives in memory and resets on restart; move to a DB when persistence matters.
  const marus = new Map(); // maruId -> { id, name, invite, members: Set<userId>, texts, voices }
  const users = new Map(); // userId -> { id, token, name, color, sockets: Set, away, leaveTimer }
  const tokens = new Map(); // secret session token -> userId
  const messages = new Map(); // textChannelId -> message[]
  const files = new Map(); // fileId -> { name, data }
  let colorIdx = 0;

  const addText = (maru, name, desc = '') => {
    const c = { id: id(), name, desc };
    maru.texts.push(c);
    messages.set(c.id, []);
    return c;
  };
  const addVoice = (maru, name) => maru.voices.push({ id: id(), name, people: [] });
  const createMaru = (name, ownerId) => {
    const m = { id: id(), name, invite: randomUUID(), members: new Set([ownerId]), texts: [], voices: [] };
    addText(m, '잡담', '편하게 이야기 나누는 채널이에요');
    addVoice(m, '음성채팅');
    marus.set(m.id, m);
    return m;
  };
  const deleteMaru = (m) => {
    for (const c of m.texts) {
      for (const msg of messages.get(c.id)) if (msg.file) files.delete(msg.file.id);
      messages.delete(c.id);
    }
    marus.delete(m.id);
  };

  const marusOf = (uid) => [...marus.values()].filter((m) => m.members.has(uid));
  const maruOfText = (cid) => [...marus.values()].find((m) => m.texts.some((c) => c.id === cid));
  const maruOfRoom = (rid) => [...marus.values()].find((m) => m.voices.some((v) => v.id === rid));
  const roomOf = (sid) => [...marus.values()].flatMap((m) => m.voices).find((v) => v.people.some((p) => p.sid === sid));
  const messagesOf = (list) => Object.fromEntries(list.flatMap((m) => m.texts.map((c) => [c.id, messages.get(c.id)])));
  const stateFor = (uid) => {
    const list = marusOf(uid);
    const ids = new Set([uid, ...list.flatMap((m) => [...m.members])]);
    return {
      marus: list.map((m) => ({ ...m, members: [...m.members] })),
      users: Object.fromEntries([...ids].map((i) => users.get(i)).filter(Boolean).map((u) => [u.id, {
        id: u.id, name: u.name, color: u.color,
        status: u.sockets.size ? (u.away ? 'away' : 'online') : 'offline',
      }])),
    };
  };
  // shortcut: every change re-sends each user their whole visible state; fine for small groups, diff it if it gets heavy.
  const sync = () => {
    for (const u of users.values()) {
      if (!u.sockets.size) continue;
      const st = stateFor(u.id);
      u.sockets.forEach((s) => s.emit('state', st));
    }
  };
  const removeUser = (u) => {
    for (const m of marusOf(u.id)) {
      m.members.delete(u.id);
      if (!m.members.size) deleteMaru(m);
    }
    users.delete(u.id);
    tokens.delete(u.token);
    sync();
  };

  let vite;
  const server = http.createServer((req, res) => {
    const m = req.url.match(/^\/files\/([\w-]+)$/);
    if (m) {
      const f = files.get(m[1]);
      if (!f) return res.writeHead(404).end();
      // Always download, never render: uploads are untrusted and share our origin.
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`,
        'X-Content-Type-Options': 'nosniff',
      });
      return res.end(f.data);
    }
    if (vite) return vite.middlewares(req, res);
    serveStatic(req, res);
  });

  // destroyUpgrade off so Vite's HMR websocket on the same server survives.
  const io = new Server(server, { maxHttpBufferSize: MAX_FILE + 64 * 1024, destroyUpgrade: false });

  io.on('connection', (socket) => {
    let user = null;
    const on = (ev, fn) => socket.on(ev, (...args) => user && fn(...args));
    const member = (m) => m?.members.has(user.id);
    const leaveVoice = () => {
      const room = roomOf(socket.id);
      if (room) room.people = room.people.filter((p) => p.sid !== socket.id);
      return !!room;
    };

    // The token is a per-tab secret; the userId is public (other members see it), so it can't be used to sign in.
    socket.on('hello', ({ token, name } = {}, ack) => {
      if (user) return;
      name = clean(name, 20);
      if (!name) return reply(ack, { error: '닉네임을 입력해주세요' });
      user = users.get(tokens.get(token));
      if (!user) {
        user = { id: id(), token: randomUUID(), color: COLORS[colorIdx++ % COLORS.length], sockets: new Set(), away: false };
        users.set(user.id, user);
        tokens.set(user.token, user.id);
      }
      clearTimeout(user.leaveTimer);
      user.name = name;
      user.sockets.add(socket);
      reply(ack, { token: user.token, userId: user.id, state: stateFor(user.id), messages: messagesOf(marusOf(user.id)) });
      sync();
    });

    on('maru:create', ({ name } = {}, ack) => {
      name = clean(name, 30);
      if (!name) return reply(ack, { error: '마루 이름을 입력해주세요' });
      const m = createMaru(name, user.id);
      sync();
      reply(ack, { maruId: m.id, messages: messagesOf([m]) });
    });

    on('maru:join', ({ invite } = {}, ack) => {
      const m = [...marus.values()].find((x) => x.invite === invite);
      if (!m) return reply(ack, { error: '초대 링크가 올바르지 않거나, 이미 사라진 마루예요' });
      m.members.add(user.id);
      sync();
      reply(ack, { maruId: m.id, messages: messagesOf([m]) });
    });

    on('text:create', ({ maruId, name } = {}, ack) => {
      const m = marus.get(maruId);
      name = clean(name, 30).replace(/\s+/g, '-');
      if (!member(m)) return reply(ack, { error: '참여 중인 마루가 아니에요' });
      if (!name) return reply(ack, { error: '이름을 입력해주세요' });
      const c = addText(m, name);
      sync();
      reply(ack, { channelId: c.id });
    });

    on('voice:create', ({ maruId, name } = {}, ack) => {
      const m = marus.get(maruId);
      name = clean(name, 30);
      if (!member(m)) return reply(ack, { error: '참여 중인 마루가 아니에요' });
      if (!name) return reply(ack, { error: '이름을 입력해주세요' });
      addVoice(m, name);
      sync();
      reply(ack, { ok: true });
    });

    on('message:send', ({ channelId, text, file } = {}, ack) => {
      const m = maruOfText(channelId);
      if (!member(m)) return reply(ack, { error: '참여 중인 채널이 아니에요' });
      text = clean(text, 2000);
      let f;
      if (file) {
        if (!Buffer.isBuffer(file.data) || file.data.length > MAX_FILE) return reply(ack, { error: '파일은 10MB까지 올릴 수 있어요' });
        f = { id: randomUUID(), name: clean(file.name, 120) || 'file', size: file.data.length };
        files.set(f.id, { name: f.name, data: file.data });
      }
      if (!text && !f) return reply(ack, { error: '빈 메시지예요' });
      const message = { id: id(), userId: user.id, text, file: f, at: Date.now() };
      const list = messages.get(channelId);
      list.push(message);
      if (list.length > MAX_HISTORY) {
        const old = list.shift();
        if (old.file) files.delete(old.file.id);
      }
      for (const uid of m.members) users.get(uid)?.sockets.forEach((s) => s.emit('message', { channelId, message }));
      reply(ack, { ok: true });
    });

    on('voice:join', ({ roomId } = {}, ack) => {
      const m = maruOfRoom(roomId);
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
      const me = roomOf(socket.id)?.people.find((p) => p.sid === socket.id);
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
      if (roomOf(socket.id)?.people.some((p) => p.sid === to)) io.to(to).emit('signal', { from: socket.id, data });
    });

    socket.on('disconnect', () => {
      if (!user) return;
      leaveVoice();
      user.sockets.delete(socket);
      // Closing the browser leaves every maru; the grace period keeps a page refresh from doing so.
      if (!user.sockets.size) {
        const u = user;
        u.leaveTimer = setTimeout(() => removeUser(u), leaveGraceMs);
      }
      sync();
    });
  });

  if (dev) {
    const { createServer } = await import('vite');
    const root = fileURLToPath(new URL('.', import.meta.url));
    vite = await createServer({ root, appType: 'spa', server: { middlewareMode: true, hmr: { server } } });
  }
  await new Promise((r) => server.listen(port, r));
  return { server, io, port: server.address().port, close: () => { io.close(); vite?.close(); } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { port } = await start(Number(process.env.PORT) || 3000, { dev: !process.argv.includes('--prod') });
  console.log(`마루 → http://localhost:${port}`);
}
