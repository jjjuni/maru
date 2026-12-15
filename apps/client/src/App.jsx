import { Fragment, useEffect, useId, useReducer, useRef, useState } from 'react';
import { session, socket, voice } from './socket.js';

const MAX_FILE = 10 * 1024 * 1024;
const STATUS = { online: '온라인', away: '자리 비움', offline: '오프라인' };
const inviteFromUrl = new URLSearchParams(location.search).get('invite');

const fmtDay = (t) => new Date(t).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });
const fmtTime = (t) => new Date(t).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
const fmtSize = (n) => (n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
const inviteLink = (maru) => `${location.origin}/?invite=${maru.invite}`;
// Accepts a full invite link or just the code.
const inviteCode = (v) => {
  try {
    return new URL(v).searchParams.get('invite') ?? v;
  } catch {
    return v;
  }
};

export default function App() {
  const [name, setName] = useState(null);
  const [data, setData] = useState(null);
  const [messages, setMessages] = useState({});
  const [maruId, setMaruId] = useState(null);
  const [channelId, setChannelId] = useState(null);
  const [unread, setUnread] = useState({});
  const [modal, setModal] = useState(null); // 'maru' | 'text' | 'voice' | 'invite'
  const [inviteError, setInviteError] = useState(null);
  const [, rerender] = useReducer((x) => x + 1, 0);
  const activeRef = useRef();

  const enterMaru = (res) => {
    setMessages((m) => ({ ...m, ...res.messages }));
    setMaruId(res.maruId);
    setChannelId(null);
    setModal(null);
  };

  useEffect(() => {
    if (!name) return;
    voice.onChange = rerender;
    const onConnect = () =>
      socket.emit('hello', { token: sessionStorage.maruToken, name }, async (res) => {
        if (res.error) return setInviteError(res.error);
        sessionStorage.maruToken = res.token;
        session.userId = res.userId;
        setMessages(res.messages);
        setData(res.state);
        const code = new URLSearchParams(location.search).get('invite');
        if (code) {
          history.replaceState(null, '', '/');
          const r = await socket.emitWithAck('maru:join', { invite: code });
          if (r.error) setInviteError(r.error);
          else enterMaru(r);
        }
      });
    const onState = (s) => {
      setData(s);
      voice.onState(s);
    };
    const onMessage = ({ channelId: cid, message }) => {
      setMessages((m) => ({ ...m, [cid]: [...(m[cid] ?? []), message] }));
      if (cid !== activeRef.current && message.userId !== session.userId) setUnread((u) => ({ ...u, [cid]: (u[cid] ?? 0) + 1 }));
    };
    const onVisibility = () => socket.emit('status', { away: document.hidden });
    socket.on('connect', onConnect);
    socket.on('state', onState);
    socket.on('message', onMessage);
    document.addEventListener('visibilitychange', onVisibility);
    socket.connect();
    return () => {
      socket.off('connect', onConnect);
      socket.off('state', onState);
      socket.off('message', onMessage);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [name]);

  const maru = data?.marus.find((m) => m.id === maruId) ?? data?.marus[0];
  const channel = maru?.texts.find((c) => c.id === channelId) ?? maru?.texts[0];
  activeRef.current = channel?.id;
  useEffect(() => {
    if (channel) setUnread((u) => ({ ...u, [channel.id]: 0 }));
  }, [channel?.id]);

  if (!name) return <NameGate onDone={setName} />;
  if (!data) return <div className="loading">마루에 연결하는 중…</div>;

  const users = data.users;
  const me = users[session.userId];
  const header = (tabs) => (
    <header className="top">
      <div className="brand">
        <Logo />
        <span>마루</span>
      </div>
      {tabs}
      <div className="profile" title={`${me.name} · ${STATUS[me.status]}`}>
        <Avatar user={me} size={38} showStatus />
      </div>
    </header>
  );

  if (!maru) {
    return (
      <div className="app">
        {header(null)}
        <div className="start-wrap">
          <div className="card start">
            <Logo size={56} />
            <h1>{me.name}님, 마루를 시작해볼까요?</h1>
            <MaruStart key={inviteError} onEnter={enterMaru} error={inviteError} />
          </div>
        </div>
      </div>
    );
  }

  const createText = async (n) => {
    const r = await socket.emitWithAck('text:create', { maruId: maru.id, name: n });
    if (r.error) return r.error;
    setChannelId(r.channelId);
    setModal(null);
  };
  const createVoice = async (n) => {
    const r = await socket.emitWithAck('voice:create', { maruId: maru.id, name: n });
    if (r.error) return r.error;
    setModal(null);
  };
  const join = (roomId) => voice.join(roomId).catch((e) => alert(`음성채팅에 들어갈 수 없어요: ${e.message}`));
  const myRoom = voice.roomId && data.marus.flatMap((m) => m.voices).find((v) => v.id === voice.roomId);
  const members = maru.members.map((id) => users[id]).filter(Boolean);

  return (
    <div className="app">
      {header(
        <nav className="tabs" aria-label="내 마루">
          {data.marus.map((m) => {
            const on = m.id === maru.id;
            return (
              <button key={m.id} className={on ? 'tab on' : 'tab'} aria-current={on || undefined} onClick={() => enterMaru({ maruId: m.id })}>
                {m.name}
                {!on && m.texts.some((c) => unread[c.id]) && <span className="dot" role="img" aria-label="새 소식" />}
              </button>
            );
          })}
          <button className="tab icon" aria-label="새 마루 만들기 또는 참가" onClick={() => setModal('maru')}>
            <Icon name="plus" />
          </button>
        </nav>,
      )}

      <div className="cols">
        <aside className="left" aria-label="텍스트채팅">
          <div className="maru-head">
            <div className="maru-name">{maru.name}</div>
            <div className="sub">
              멤버 {members.length}명 · {members.filter((u) => u.status !== 'offline').length}명 접속 중
            </div>
            <button className="invite-btn" onClick={() => setModal('invite')}>
              <Icon name="link" size={16} />
              초대하기
            </button>
          </div>
          <div className="section">
            텍스트채팅
            <button className="mini" aria-label="텍스트채팅 추가" onClick={() => setModal('text')}>
              <Icon name="plus" size={16} />
            </button>
          </div>
          {maru.texts.map((c) => (
            <button key={c.id} className={c.id === channel.id ? 'chan on' : unread[c.id] ? 'chan new' : 'chan'} onClick={() => setChannelId(c.id)}>
              <span className="hash">#</span>
              {c.name}
              {unread[c.id] > 0 && <span className="badge" aria-label={`안 읽은 메시지 ${unread[c.id]}개`}>{unread[c.id]}</span>}
            </button>
          ))}
        </aside>

        <main className="chat">
          <div className="chat-head">
            <h1>
              <span className="hash">#</span> {channel.name}
            </h1>
            {channel.desc && <span className="desc">{channel.desc}</span>}
          </div>
          {myRoom && <Screens room={myRoom} users={users} />}
          <Messages list={messages[channel.id] ?? []} users={users} />
          <div className="bottom">
            {myRoom && <CallBar room={myRoom} />}
            <Composer channel={channel} />
          </div>
        </main>

        <VoicePanel maru={maru} members={members} onJoin={join} onCreate={() => setModal('voice')} />
      </div>

      {modal === 'maru' && (
        <Modal title="새 마루" onClose={() => setModal(null)}>
          <MaruStart onEnter={enterMaru} />
        </Modal>
      )}
      {modal === 'text' && (
        <Modal title="텍스트채팅 만들기" onClose={() => setModal(null)}>
          <NameForm label="채널 이름" placeholder="예: 자료-공유" button="만들기" onSubmit={createText} />
        </Modal>
      )}
      {modal === 'voice' && (
        <Modal title="음성채팅 만들기" onClose={() => setModal(null)}>
          <NameForm label="방 이름" placeholder="예: 모각코" button="만들기" onSubmit={createVoice} />
        </Modal>
      )}
      {modal === 'invite' && (
        <Modal title={`${maru.name}에 초대하기`} onClose={() => setModal(null)}>
          <InviteLink link={inviteLink(maru)} />
        </Modal>
      )}
    </div>
  );
}

function NameGate({ onDone }) {
  const [v, setV] = useState(localStorage.maruName ?? '');
  const submit = (e) => {
    e.preventDefault();
    const n = v.trim();
    if (!n) return;
    localStorage.maruName = n;
    onDone(n);
  };
  return (
    <form className="gate" onSubmit={submit}>
      <Logo size={64} />
      <h1>{inviteFromUrl ? '마루에 초대받았어요' : '마루에 오신 걸 환영해요'}</h1>
      <label htmlFor="nick">닉네임</label>
      <input id="nick" value={v} maxLength={20} autoFocus onChange={(e) => setV(e.target.value)} />
      <button className="primary" disabled={!v.trim()}>
        {inviteFromUrl ? '마루 들어가기' : '시작하기'}
      </button>
    </form>
  );
}

function MaruStart({ onEnter, error }) {
  const [mode, setMode] = useState(error ? 'join' : 'create');
  const create = async (name) => {
    const r = await socket.emitWithAck('maru:create', { name });
    if (r.error) return r.error;
    onEnter(r);
  };
  const joinMaru = async (link) => {
    const r = await socket.emitWithAck('maru:join', { invite: inviteCode(link) });
    if (r.error) return r.error;
    onEnter(r);
  };
  return (
    <div className="maru-start">
      <div className="tabs seg" role="group" aria-label="시작 방법">
        <button type="button" className={mode === 'create' ? 'tab on' : 'tab'} aria-pressed={mode === 'create'} onClick={() => setMode('create')}>
          마루 만들기
        </button>
        <button type="button" className={mode === 'join' ? 'tab on' : 'tab'} aria-pressed={mode === 'join'} onClick={() => setMode('join')}>
          마루 참가
        </button>
      </div>
      {mode === 'create' ? (
        <NameForm key="create" label="마루 이름" placeholder="예: 개발 스터디" hint="만든 뒤 초대 링크를 보내 사람들을 부를 수 있어요." button="만들기" onSubmit={create} />
      ) : (
        <NameForm key="join" label="초대 링크" placeholder="https://…/?invite=…" hint="마루에 있는 사람에게 받은 초대 링크를 붙여 넣어요." button="참가하기" error={error} maxLength={300} onSubmit={joinMaru} />
      )}
    </div>
  );
}

// One-field form; onSubmit resolves to an error message, or nothing on success.
function NameForm({ label, placeholder, hint, button, error: initialError, maxLength = 30, onSubmit }) {
  const id = useId();
  const [v, setV] = useState('');
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!v.trim() || busy) return;
    setBusy(true);
    const err = await onSubmit(v.trim());
    setBusy(false);
    setError(err);
  };
  return (
    <form className="name-form" onSubmit={submit}>
      <label htmlFor={id}>{label}</label>
      <input id={id} value={v} maxLength={maxLength} placeholder={placeholder} autoFocus autoComplete="off" onChange={(e) => setV(e.target.value)} />
      {hint && <p className="sub">{hint}</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="primary" disabled={!v.trim() || busy}>
        {button}
      </button>
    </form>
  );
}

function InviteLink({ link }) {
  const id = useId();
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard?.writeText(link).then(
      () => setCopied(true),
      () => {},
    );
  return (
    <div className="name-form">
      <label htmlFor={id}>초대 링크</label>
      <div className="copy-row">
        <input id={id} value={link} readOnly onFocus={(e) => e.target.select()} />
        <button type="button" className="primary" onClick={copy}>
          {copied ? '복사됐어요' : '복사'}
        </button>
      </div>
      <p className="sub">링크를 받은 사람만 이 마루에 들어올 수 있어요. 모두 나가면 마루는 사라져요.</p>
    </div>
  );
}

function Modal({ title, onClose, children }) {
  const ref = useRef();
  useEffect(() => ref.current.showModal(), []);
  return (
    // Native <dialog>: focus trap and Esc come for free; clicking the backdrop closes it.
    <dialog ref={ref} className="modal" aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="modal-body">
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="mini" aria-label="닫기" onClick={() => ref.current.close()}>
            <Icon name="x" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

function Messages({ list, users }) {
  const ref = useRef();
  useEffect(() => {
    ref.current.scrollTop = ref.current.scrollHeight;
  }, [list]);
  return (
    <div className="msgs" ref={ref}>
      {list.length === 0 && <div className="no-msgs">아직 메시지가 없어요. 첫 메시지를 남겨보세요.</div>}
      {list.map((m, i) => {
        const day = fmtDay(m.at);
        return (
          <Fragment key={m.id}>
            {(i === 0 || fmtDay(list[i - 1].at) !== day) && <div className="day">{day}</div>}
            <Message m={m} user={users[m.userId]} mine={m.userId === session.userId} />
          </Fragment>
        );
      })}
    </div>
  );
}

function Message({ m, user, mine }) {
  const body = (
    <>
      {m.text && <div className="bubble">{m.text}</div>}
      {m.file && (
        <div className="file">
          <span className="file-icon">
            <Icon name="file" size={20} />
          </span>
          <div>
            <a href={`/files/${m.file.id}`} download={m.file.name}>
              {m.file.name}
            </a>
            <div className="sub">{fmtSize(m.file.size)}</div>
          </div>
        </div>
      )}
    </>
  );
  if (mine) {
    return (
      <div className="msg mine">
        <div className="time">{fmtTime(m.at)}</div>
        {body}
      </div>
    );
  }
  return (
    <div className="msg">
      <Avatar user={user} size={34} />
      <div className="msg-body">
        <div className="meta">
          <b>{user?.name ?? '나간 사용자'}</b>
          <span className="time">{fmtTime(m.at)}</span>
        </div>
        {body}
      </div>
    </div>
  );
}

function Composer({ channel }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef();
  // Text clears at once so the next message can be typed while this one is in flight; files block the attach button.
  const send = async (file) => {
    const t = file ? '' : text;
    if (!t.trim() && !file) return;
    if (file) setBusy(true);
    else setText('');
    const res = await socket.emitWithAck('message:send', { channelId: channel.id, text: t, file });
    if (file) setBusy(false);
    if (res.error) {
      if (t) setText((cur) => cur || t);
      alert(res.error);
    }
  };
  const pick = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > MAX_FILE) return alert('파일은 10MB까지 올릴 수 있어요');
    send({ name: f.name, data: await f.arrayBuffer() });
  };
  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <label htmlFor="msg" className="sr">
        메시지 입력
      </label>
      <input id="msg" value={text} maxLength={2000} placeholder={`#${channel.name}에 메시지 보내기`} autoComplete="off" onChange={(e) => setText(e.target.value)} />
      <input ref={fileRef} type="file" hidden onChange={pick} />
      <button type="button" className="icon-btn" aria-label="파일 첨부" disabled={busy} onClick={() => fileRef.current.click()}>
        <Icon name="clip" />
      </button>
      <button className="icon-btn send" aria-label="보내기">
        <Icon name="send" />
      </button>
    </form>
  );
}

function CallBar({ room }) {
  const share = () => voice.toggleScreen().catch((e) => e.name !== 'NotAllowedError' && alert(`화면 공유를 시작할 수 없어요: ${e.message}`));
  return (
    <div className="callbar" role="region" aria-label="음성 연결">
      <span className="live" />
      <span className="call-name">
        {room.name}에 연결됨 · {room.people.length}명
      </span>
      <button className={voice.muted ? 'cb off' : 'cb'} aria-label={voice.muted ? '마이크 켜기' : '마이크 끄기'} onClick={() => voice.toggleMute()}>
        <Icon name={voice.muted ? 'micOff' : 'mic'} />
      </button>
      <button className={voice.deafened ? 'cb off' : 'cb'} aria-label={voice.deafened ? '소리 켜기' : '소리 끄기'} onClick={() => voice.toggleDeafen()}>
        <Icon name={voice.deafened ? 'headOff' : 'head'} />
      </button>
      <button className={voice.screen ? 'cb on' : 'cb'} aria-label={voice.screen ? '화면 공유 중지' : '화면 공유'} onClick={share}>
        <Icon name="screen" />
      </button>
      <button className="leave" onClick={() => voice.leave()}>
        나가기
      </button>
    </div>
  );
}

function Screens({ room, users }) {
  const sharers = room.people.filter((p) => p.sharing);
  if (!sharers.length) return null;
  return (
    <div className="screens">
      {sharers.map((p) => (
        <Video key={p.sid} stream={p.sid === socket.id ? voice.screen : voice.peers.get(p.sid)?.screen} label={`${users[p.userId]?.name ?? ''}님의 화면`} />
      ))}
    </div>
  );
}

function Video({ stream, label }) {
  const ref = useRef();
  useEffect(() => {
    ref.current.srcObject = stream ?? null;
  }, [stream]);
  return (
    <figure className="screen">
      <video ref={ref} autoPlay playsInline muted />
      <figcaption>{label}</figcaption>
    </figure>
  );
}

function VoicePanel({ maru, members, onJoin, onCreate }) {
  const inVoice = new Set(maru.voices.flatMap((v) => v.people.map((p) => p.userId)));
  const order = { online: 0, away: 1, offline: 2 };
  const others = members.filter((u) => !inVoice.has(u.id)).sort((a, b) => order[a.status] - order[b.status]);
  const byId = Object.fromEntries(members.map((u) => [u.id, u]));
  return (
    <aside className="right" aria-label="음성채팅">
      <div className="right-head">
        <h2>음성채팅</h2>
        <button className="mini" aria-label="음성채팅 추가" onClick={onCreate}>
          <Icon name="plus" />
        </button>
      </div>
      {maru.voices.map((v) => {
        const mine = v.id === voice.roomId;
        const n = v.people.length;
        return (
          <section key={v.id} className={mine ? 'vcard on' : n ? 'vcard' : 'vcard empty'} aria-label={v.name}>
            <div className="vhead">
              <b>{v.name}</b>
              <span className={n ? 'talking' : 'sub'}>{n ? `대화 중 · ${n}명` : '비어 있음'}</span>
            </div>
            {n > 0 && (
              <div className="people">
                {v.people.map((p) => (
                  <Person key={p.sid} p={p} user={byId[p.userId]} me={p.sid === socket.id} />
                ))}
              </div>
            )}
            {!mine && (
              <button className="enter" onClick={() => onJoin(v.id)}>
                들어가기
              </button>
            )}
          </section>
        );
      })}
      <div className="members">
        <div className="section">멤버</div>
        {others.map((u) => (
          <div key={u.id} className={u.status === 'offline' ? 'member off' : 'member'}>
            <Avatar user={u} size={28} />
            <span className="member-name">
              {u.name}
              {u.id === session.userId && ' (나)'}
            </span>
            <span className="sub">{STATUS[u.status]}</span>
          </div>
        ))}
      </div>
    </aside>
  );
}

function Person({ p, user, me }) {
  const badge = p.deafened ? ['headOff', '소리 꺼짐'] : p.muted ? ['micOff', '마이크 꺼짐'] : null;
  return (
    <div className="person">
      <span className={p.speaking && !p.muted ? 'avatar-wrap speaking' : 'avatar-wrap'}>
        <Avatar user={user} size={52} />
        {badge && (
          <span className="mute-badge" role="img" aria-label={badge[1]}>
            <Icon name={badge[0]} size={13} />
          </span>
        )}
      </span>
      <span className="person-name">
        {user?.name}
        {me && ' (나)'}
        {p.sharing && <span className="sub"> · 화면 공유</span>}
      </span>
    </div>
  );
}

function Avatar({ user, size, showStatus }) {
  return (
    <span className="avatar" style={{ width: size, height: size, background: user?.status === 'offline' ? '#E4DBCD' : user?.color, fontSize: size > 40 ? 16 : size > 30 ? 13 : 12 }}>
      {user?.name?.[0] ?? '?'}
      {showStatus && <span className={`st ${user.status}`} />}
    </span>
  );
}

function Logo({ size = 36 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect x="4" y="4" width="56" height="56" rx="16" fill="#9A5B26" />
      <rect x="14" y="15.5" width="20" height="8" rx="2" fill="#FFFDF8" />
      <rect x="37" y="15.5" width="13" height="8" rx="2" fill="#F1DDC6" />
      <rect x="14" y="28" width="9" height="8" rx="2" fill="#F1DDC6" />
      <rect x="26" y="28" width="24" height="8" rx="2" fill="#FFFDF8" />
      <rect x="14" y="40.5" width="26" height="8" rx="2" fill="#FFFDF8" />
      <rect x="43" y="40.5" width="7" height="8" rx="2" fill="#F1DDC6" />
      <g fill="none" stroke="#9A5B26" strokeWidth="1.1" strokeLinecap="round" opacity="0.55">
        <path d="M17 19.5c3-1.2 6 1.2 9 0s4-1 6 0" />
        <path d="M29 32c3 1.2 5-1.2 8 0" />
        <path d="M17 44.5c4-1.2 7 1.2 11 0s6-1 9 0" />
      </g>
      {size > 48 && <ellipse cx="44" cy="32" rx="2.2" ry="1.4" fill="none" stroke="#9A5B26" strokeWidth="1.1" opacity="0.55" />}
    </svg>
  );
}

const MIC = (
  <>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </>
);
const HEAD = (
  <>
    <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
    <rect x="3" y="14" width="4" height="6" rx="1.5" />
    <rect x="17" y="14" width="4" height="6" rx="1.5" />
  </>
);
const SLASH = <path d="M4 4l16 16" />;
const ICONS = {
  plus: <path d="M12 5v14M5 12h14" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  mic: MIC,
  micOff: (
    <>
      {MIC}
      {SLASH}
    </>
  ),
  head: HEAD,
  headOff: (
    <>
      {HEAD}
      {SLASH}
    </>
  ),
  screen: (
    <>
      <rect x="3" y="4" width="18" height="13" rx="2" />
      <path d="M8 21h8M12 17v4M12 13V8M9.5 10.5L12 8l2.5 2.5" />
    </>
  ),
  send: <path d="M5 12h14M13 6l6 6-6 6" />,
  clip: <path d="M21 11l-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7" />,
  file: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
    </>
  ),
};

function Icon({ name, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}
