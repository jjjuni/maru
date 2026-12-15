import { useEffect, useReducer, useRef, useState } from 'react';
import type { ChatMessage, MessageMap, State } from '@maru/shared';
import { session, socket, voice } from './socket.ts';
import { inviteLink } from './lib/format.ts';
import { CallBar } from './components/CallBar.tsx';
import { ChannelList } from './components/ChannelList.tsx';
import { Composer } from './components/Composer.tsx';
import { InviteLink } from './components/InviteLink.tsx';
import { Logo } from './components/Logo.tsx';
import { MaruStart, type Entered } from './components/MaruStart.tsx';
import { MaruTabs } from './components/MaruTabs.tsx';
import { Messages } from './components/Messages.tsx';
import { Modal } from './components/Modal.tsx';
import { NameForm } from './components/NameForm.tsx';
import { NameGate } from './components/NameGate.tsx';
import { Screens } from './components/Screens.tsx';
import { TopBar } from './components/TopBar.tsx';
import { VoicePanel } from './components/VoicePanel.tsx';

export default function App() {
  const [name, setName] = useState<string | null>(null);
  const [data, setData] = useState<State | null>(null);
  const [messages, setMessages] = useState<MessageMap>({});
  const [maruId, setMaruId] = useState<string | null>(null);
  const [channelId, setChannelId] = useState<string | null>(null);
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [modal, setModal] = useState<'maru' | 'text' | 'voice' | 'invite' | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const activeRef = useRef<string | undefined>(undefined);

  const enterMaru = (res: Entered) => {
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
        if ('error' in res) return setInviteError(res.error);
        sessionStorage.maruToken = res.token;
        session.userId = res.userId;
        setMessages(res.messages);
        setData(res.state);
        const code = new URLSearchParams(location.search).get('invite');
        if (code) {
          history.replaceState(null, '', '/');
          const r = await socket.emitWithAck('maru:join', { invite: code });
          if ('error' in r) setInviteError(r.error);
          else enterMaru(r);
        }
      });
    const onState = (s: State) => {
      setData(s);
      voice.onState(s);
    };
    const onMessage = ({ channelId: cid, message }: { channelId: string; message: ChatMessage }) => {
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
  // Every maru starts with a text channel and channels cannot be deleted, so a maru always has one.
  const channel = (maru?.texts.find((c) => c.id === channelId) ?? maru?.texts[0])!;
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

  const createText = async (n: string) => {
    const r = await socket.emitWithAck('text:create', { maruId: maru.id, name: n });
    if ('error' in r) return r.error;
    setChannelId(r.channelId);
    setModal(null);
  };
  const createVoice = async (n: string) => {
    const r = await socket.emitWithAck('voice:create', { maruId: maru.id, name: n });
    if ('error' in r) return r.error;
    setModal(null);
  };
  const join = (roomId: string) => voice.join(roomId).catch((e: Error) => alert(`음성채팅에 들어갈 수 없어요: ${e.message}`));
  const myRoom = voice.roomId && data.marus.flatMap((m) => m.voices).find((v) => v.id === voice.roomId);
  const members = maru.members.flatMap((id) => users[id] ?? []);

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
