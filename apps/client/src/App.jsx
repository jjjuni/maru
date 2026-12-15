import { useEffect, useReducer, useRef, useState } from 'react';
import { session, socket, voice } from './socket.js';
import { inviteLink } from './lib/format.js';
import { CallBar } from './components/CallBar.jsx';
import { ChannelList } from './components/ChannelList.jsx';
import { Composer } from './components/Composer.jsx';
import { InviteLink } from './components/InviteLink.jsx';
import { Logo } from './components/Logo.jsx';
import { MaruStart } from './components/MaruStart.jsx';
import { MaruTabs } from './components/MaruTabs.jsx';
import { Messages } from './components/Messages.jsx';
import { Modal } from './components/Modal.jsx';
import { NameForm } from './components/NameForm.jsx';
import { NameGate } from './components/NameGate.jsx';
import { Screens } from './components/Screens.jsx';
import { TopBar } from './components/TopBar.jsx';
import { VoicePanel } from './components/VoicePanel.jsx';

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
  if (!data) return <div className="grid h-screen place-items-center text-muted">마루에 연결하는 중…</div>;

  const users = data.users;
  const me = users[session.userId];

  if (!maru) {
    return (
      <div className="flex h-screen min-w-[1000px] flex-col">
        <TopBar me={me} />
        <div className="grid flex-1 place-items-center overflow-y-auto p-6">
          <div className="flex w-[420px] max-w-full flex-col items-center gap-3 rounded-[18px] border border-line bg-surface p-8">
            <Logo size={56} />
            <h1 className="mt-1 mb-2 text-center text-lg font-bold">{me.name}님, 마루를 시작해볼까요?</h1>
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
    <div className="flex h-screen min-w-[1000px] flex-col">
      <TopBar me={me}>
        <MaruTabs marus={data.marus} current={maru} unread={unread} onSelect={(id) => enterMaru({ maruId: id })} onAdd={() => setModal('maru')} />
      </TopBar>

      <div className="flex min-h-0 flex-1 gap-3 p-3">
        <ChannelList maru={maru} members={members} channel={channel} unread={unread} onSelect={setChannelId} onInvite={() => setModal('invite')} onAdd={() => setModal('text')} />

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[18px] border border-line bg-surface">
          <div className="flex h-[60px] flex-none items-center gap-2.5 border-b border-line-soft px-[22px]">
            <h1 className="text-[17px] font-bold whitespace-nowrap">
              <span className="text-accent">#</span> {channel.name}
            </h1>
            {channel.desc && <span className="truncate text-[13px] text-muted">{channel.desc}</span>}
          </div>
          {myRoom && <Screens room={myRoom} users={users} />}
          <Messages list={messages[channel.id] ?? []} users={users} />
          <div className="flex flex-none flex-col gap-3 px-[22px] pb-5">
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
