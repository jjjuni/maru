import type { Maru, PublicUser, Status, VoicePerson } from '@maru/shared';
import { session, socket, voice } from '../socket.ts';
import { STATUS } from '../lib/format.ts';
import { Avatar } from './Avatar.tsx';
import { Icon, type IconName } from './Icon.tsx';
import { MINI, SUB } from './ui.ts';

interface Props {
  maru: Maru;
  members: PublicUser[];
  onJoin: (roomId: string) => void;
  onCreate: () => void;
}

export function VoicePanel({ maru, members, onJoin, onCreate }: Props) {
  const inVoice = new Set(maru.voices.flatMap((v) => v.people.map((p) => p.userId)));
  const order: Record<Status, number> = { online: 0, away: 1, offline: 2 };
  const others = members.filter((u) => !inVoice.has(u.id)).sort((a, b) => order[a.status] - order[b.status]);
  const byId = Object.fromEntries(members.map((u) => [u.id, u]));
  return (
    <aside className="flex w-[300px] max-w-[85vw] flex-none flex-col gap-3 overflow-y-auto py-1" aria-label="음성채팅">
      <div className="flex items-center justify-between px-1.5 pt-3">
        <h2 className="text-[15px] font-bold">음성채팅</h2>
        <button className={MINI} aria-label="음성채팅 추가" onClick={onCreate}>
          <Icon name="plus" />
        </button>
      </div>
      {maru.voices.map((v) => {
        const mine = v.id === voice.roomId;
        const n = v.people.length;
        return (
          <section key={v.id} className={`flex flex-col rounded-2xl p-4 ${mine ? 'gap-3.5 border-[1.5px] border-accent bg-surface' : n ? 'gap-3.5 border border-line bg-surface' : 'gap-3 border border-line bg-surface-2'}`} aria-label={v.name}>
            <div className="flex items-center justify-between">
              <b>{v.name}</b>
              <span className={n ? 'text-xs font-semibold text-live-text' : SUB}>{n ? `대화 중 · ${n}명` : '비어 있음'}</span>
            </div>
            {n > 0 && (
              <div className="flex flex-wrap gap-4">
                {v.people.map((p) => (
                  <Person key={p.sid} p={p} user={byId[p.userId]} me={p.sid === socket.id} />
                ))}
              </div>
            )}
            {!mine && (
              <button className="h-[38px] rounded-[10px] border border-line-strong bg-surface text-[13px] font-semibold hover:border-accent" onClick={() => onJoin(v.id)}>
                들어가기
              </button>
            )}
          </section>
        );
      })}
      <div className="flex flex-col gap-2.5 px-1.5 pt-4">
        <div className="text-xs font-semibold text-muted">멤버</div>
        {others.map((u) => (
          <div key={u.id} className={`flex items-center gap-2.5 ${u.status === 'offline' ? 'text-muted' : ''}`}>
            <Avatar user={u} size={28} />
            <span className="min-w-0 flex-1 truncate">
              {u.name}
              {u.id === session.userId && ' (나)'}
            </span>
            <span className={SUB}>{STATUS[u.status]}</span>
          </div>
        ))}
      </div>
    </aside>
  );
}

function Person({ p, user, me }: { p: VoicePerson; user?: PublicUser; me: boolean }) {
  const badge: [IconName, string] | null = p.deafened ? ['headOff', '소리 꺼짐'] : p.muted ? ['micOff', '마이크 꺼짐'] : null;
  return (
    <div className="flex w-[60px] flex-col items-center gap-1.5">
      <span className={`relative rounded-full transition-shadow duration-[120ms] ${(voice.speaking.has(p.sid) || p.speaking) && !p.muted ? 'shadow-[0_0_0_3px_var(--color-surface),0_0_0_6px_var(--color-live)]' : ''}`}>
        <Avatar user={user} size={52} />
        {badge && (
          <span className="absolute -right-1 -bottom-1 flex size-[22px] items-center justify-center rounded-full bg-surface text-danger" role="img" aria-label={badge[1]}>
            <Icon name={badge[0]} size={13} />
          </span>
        )}
      </span>
      <span className="text-center text-xs wrap-anywhere">
        {user?.name}
        {me && ' (나)'}
        {p.sharing && <span className={SUB}> · 화면 공유</span>}
      </span>
    </div>
  );
}
