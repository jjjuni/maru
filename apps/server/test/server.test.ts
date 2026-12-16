import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as connect, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, Fail, ServerToClientEvents } from '@maru/shared';
import { start } from '../src/index.ts';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
type In = ServerToClientEvents;

const GRACE = 100;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const next = <E extends keyof In>(s: Client, ev: E) => new Promise<Parameters<In[E]>[0]>((r) => s.once(ev, r as never));
// Unwrap an ack that must have succeeded.
const ok = <T extends object>(res: T | Fail): T => {
  assert.ok(!('error' in res), 'error' in res ? res.error : '');
  return res as T;
};
const failed = (res: object) => 'error' in res;
// Ask the server for a fresh state push (any change triggers one).
const freshState = (s: Client) => { const p = next(s, 'state'); s.emit('status', { away: false }); return p; };

test('membership, invites, chat, voice signaling, files, auto-leave', async () => {
  const app = await start(0, { leaveGraceMs: GRACE });
  const url = `http://localhost:${app.port}`;
  const sockets: Client[] = [];
  const client = async (name: string, token?: string) => {
    const s: Client = connect(url, { forceNew: true });
    sockets.push(s);
    const res = ok(await s.emitWithAck('hello', { name, token }));
    return { s, res };
  };
  try {
    const [a, b, c] = await Promise.all(['a', 'b', 'c'].map((n) => client(n)));
    assert.deepEqual(a.res.state.marus, [], 'new users start with no maru');

    const { maruId } = ok(await a.s.emitWithAck('maru:create', { name: '스터디' }));
    assert.ok(failed(await a.s.emitWithAck('maru:create', { name: '  ' })), 'blank name rejected');

    // Not a member yet: b can't post or see it.
    const stateA = await freshState(a.s);
    const m = stateA.marus.find((x) => x.id === maruId)!;
    const chan = m.texts[0].id;
    const room = m.voices[0].id;
    assert.ok(failed(await b.s.emitWithAck('message:send', { channelId: chan, text: 'hi' })));
    assert.ok(failed(await b.s.emitWithAck('voice:join', { roomId: room })));
    assert.ok(failed(await b.s.emitWithAck('maru:join', { invite: 'wrong' })));

    // Join by invite.
    const joined = ok(await b.s.emitWithAck('maru:join', { invite: m.invite }));
    assert.equal(joined.maruId, maruId);

    // Messages only reach members.
    let leaked = false;
    c.s.on('message', () => (leaked = true));
    const got = next(b.s, 'message');
    assert.deepEqual(await a.s.emitWithAck('message:send', { channelId: chan, text: '  안녕  ' }), { ok: true });
    assert.equal((await got).message.text, '안녕');
    await wait(50);
    assert.equal(leaked, false);

    // Voice: newcomer gets existing peers; signals stay inside the room.
    assert.deepEqual(await a.s.emitWithAck('voice:join', { roomId: room }), { peers: [] });
    assert.deepEqual(await b.s.emitWithAck('voice:join', { roomId: room }), { peers: [a.s.id] });
    const sig = next(a.s, 'signal');
    c.s.emit('signal', { to: a.s.id!, data: { candidate: { candidate: 'from-c' } } });
    b.s.emit('signal', { to: a.s.id!, data: { candidate: { candidate: 'from-b' } } });
    assert.deepEqual(await sig, { from: b.s.id, data: { candidate: { candidate: 'from-b' } } });

    // A tab reconnecting with its token while the server still holds its old connection (a phone back from the
    // background): the old connection is dropped, so the user isn't left in the voice room twice.
    const dropped = new Promise((r) => b.s.once('disconnect', r));
    const b2 = await client('b', b.res.token);
    await dropped;
    assert.equal(b2.res.userId, b.res.userId);
    assert.deepEqual((await freshState(a.s)).marus[0].voices[0].people.map((p) => p.sid), [a.s.id]);

    // Files are served as downloads only.
    const msg = next(a.s, 'message');
    await a.s.emitWithAck('message:send', { channelId: chan, file: { name: 'x.html', data: Buffer.from('<script>1</script>') } });
    const file = (await msg).message.file!;
    const r = await fetch(`${url}/files/${file.id}`);
    assert.equal(r.headers.get('content-type'), 'application/octet-stream');
    assert.match(r.headers.get('content-disposition') ?? '', /^attachment/);

    // A refresh (reconnect with the same token inside the grace period) keeps membership.
    a.s.disconnect();
    const a2 = await client('a', a.res.token);
    assert.equal(a2.res.userId, a.res.userId);
    assert.equal(a2.res.state.marus.length, 1);

    // Closing the browser: b leaves after the grace period; maru survives while a is in it.
    b2.s.disconnect();
    await wait(GRACE + 50);
    const st = await freshState(a2.s);
    assert.deepEqual(st.marus[0].members, [a.res.userId]);

    // Last member leaves: maru and its files are gone.
    a2.s.disconnect();
    await wait(GRACE + 50);
    assert.ok(failed(await c.s.emitWithAck('maru:join', { invite: m.invite })));
    assert.equal((await fetch(`${url}/files/${file.id}`)).status, 404);
  } finally {
    sockets.forEach((s) => s.disconnect());
    app.close();
  }
});
