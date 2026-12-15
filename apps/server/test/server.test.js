import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { start } from '../src/index.js';

const GRACE = 100;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const next = (s, ev) => new Promise((r) => s.once(ev, r));
// Ask the server for a fresh state push (any change triggers one).
const freshState = (s) => { const p = next(s, 'state'); s.emit('status', { away: false }); return p; };

test('membership, invites, chat, voice signaling, files, auto-leave', async () => {
  const app = await start(0, { leaveGraceMs: GRACE });
  const url = `http://localhost:${app.port}`;
  const sockets = [];
  const client = async (name, token) => {
    const s = connect(url, { forceNew: true });
    sockets.push(s);
    const res = await s.emitWithAck('hello', { name, token });
    return { s, res };
  };
  try {
    const [a, b, c] = await Promise.all(['a', 'b', 'c'].map((n) => client(n)));
    assert.deepEqual(a.res.state.marus, [], 'new users start with no maru');

    const { maruId } = await a.s.emitWithAck('maru:create', { name: '스터디' });
    assert.ok((await a.s.emitWithAck('maru:create', { name: '  ' })).error, 'blank name rejected');

    // Not a member yet: b can't post or see it.
    const stateA = await freshState(a.s);
    const m = stateA.marus.find((x) => x.id === maruId);
    const chan = m.texts[0].id;
    const room = m.voices[0].id;
    assert.ok((await b.s.emitWithAck('message:send', { channelId: chan, text: 'hi' })).error);
    assert.ok((await b.s.emitWithAck('voice:join', { roomId: room })).error);
    assert.ok((await b.s.emitWithAck('maru:join', { invite: 'wrong' })).error);

    // Join by invite.
    const joined = await b.s.emitWithAck('maru:join', { invite: m.invite });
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
    c.s.emit('signal', { to: a.s.id, data: { x: 0 } });
    b.s.emit('signal', { to: a.s.id, data: { x: 1 } });
    assert.deepEqual(await sig, { from: b.s.id, data: { x: 1 } });

    // Files are served as downloads only.
    const msg = next(a.s, 'message');
    await a.s.emitWithAck('message:send', { channelId: chan, file: { name: 'x.html', data: Buffer.from('<script>1</script>') } });
    const { file } = (await msg).message;
    const r = await fetch(`${url}/files/${file.id}`);
    assert.equal(r.headers.get('content-type'), 'application/octet-stream');
    assert.match(r.headers.get('content-disposition'), /^attachment/);

    // A refresh (reconnect with the same token inside the grace period) keeps membership.
    a.s.disconnect();
    const a2 = await client('a', a.res.token);
    assert.equal(a2.res.userId, a.res.userId);
    assert.equal(a2.res.state.marus.length, 1);

    // Closing the browser: b leaves after the grace period; maru survives while a is in it.
    b.s.disconnect();
    await wait(GRACE + 50);
    const st = await freshState(a2.s);
    assert.deepEqual(st.marus[0].members, [a.res.userId]);

    // Last member leaves: maru and its files are gone.
    a2.s.disconnect();
    await wait(GRACE + 50);
    assert.ok((await c.s.emitWithAck('maru:join', { invite: m.invite })).error);
    assert.equal((await fetch(`${url}/files/${file.id}`)).status, 404);
  } finally {
    sockets.forEach((s) => s.disconnect());
    app.close();
  }
});
