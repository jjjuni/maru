import type { Maru, PublicUser, TextChannel } from '@maru/shared';
import { Icon } from './Icon.tsx';
import { MINI, SUB } from './ui.ts';

interface Props {
  maru: Maru;
  members: PublicUser[];
  channel: TextChannel;
  unread: Record<string, number>;
  onSelect: (channelId: string) => void;
  onInvite: () => void;
  onAdd: () => void;
}

export function ChannelList({ maru, members, channel, unread, onSelect, onInvite, onAdd }: Props) {
  return (
    <aside className="flex w-60 max-w-[80vw] flex-none flex-col gap-1 overflow-y-auto px-2.5 py-4" aria-label="텍스트채팅">
      <div className="px-2.5 pb-3.5">
        <div className="text-[17px] font-bold">{maru.name}</div>
        <div className={SUB}>
          멤버 {members.length}명 · {members.filter((u) => u.status !== 'offline').length}명 접속 중
        </div>
        <button className="mt-2.5 inline-flex h-[34px] items-center gap-1.5 rounded-[10px] border border-line-strong bg-surface px-3 text-[13px] font-semibold text-accent hover:border-accent" onClick={onInvite}>
          <Icon name="link" size={16} />
          초대하기
        </button>
      </div>
      <div className="flex items-center justify-between px-2.5 pb-1.5 text-xs font-semibold text-muted">
        텍스트채팅
        <button className={MINI} aria-label="텍스트채팅 추가" onClick={onAdd}>
          <Icon name="plus" size={16} />
        </button>
      </div>
      {maru.texts.map((c) => {
        const on = c.id === channel.id;
        const look = on ? 'bg-surface font-semibold text-ink shadow-[0_1px_2px_rgba(42,36,28,0.08)]' : unread[c.id] ? 'font-semibold text-ink hover:bg-surface/50' : 'text-ink-2 hover:bg-surface/50';
        return (
          <button key={c.id} className={`flex min-h-10 items-center gap-2.5 rounded-[10px] px-2.5 text-left ${look}`} onClick={() => onSelect(c.id)}>
            <span className={on ? 'font-bold text-accent' : 'font-semibold text-hash'}>#</span>
            {c.name}
            {unread[c.id] > 0 && (
              <span className="ml-auto flex h-5 items-center rounded-[10px] bg-ink px-[7px] text-[11px] font-bold text-surface" aria-label={`안 읽은 메시지 ${unread[c.id]}개`}>
                {unread[c.id]}
              </span>
            )}
          </button>
        );
      })}
    </aside>
  );
}
