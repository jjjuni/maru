import { Fragment, useEffect, useRef } from 'react';
import type { ChatMessage, PublicUser } from '@maru/shared';
import { session } from '../socket.ts';
import { fmtDay, fmtSize, fmtTime } from '../lib/format.ts';
import { Avatar } from './Avatar.tsx';
import { Icon } from './Icon.tsx';
import { SUB } from './ui.ts';

export function Messages({ list, users }: { list: ChatMessage[]; users: Record<string, PublicUser> }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [list]);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 py-4 lg:px-[22px] lg:py-5 [&>:first-child]:mt-auto" ref={ref}>
      {list.length === 0 && <div className="self-center text-muted">아직 메시지가 없어요. 첫 메시지를 남겨보세요.</div>}
      {list.map((m, i) => {
        const day = fmtDay(m.at);
        return (
          <Fragment key={m.id}>
            {(i === 0 || fmtDay(list[i - 1].at) !== day) && <div className="self-center rounded-xl bg-chip px-3 py-1 text-xs font-medium text-muted">{day}</div>}
            <Message m={m} user={users[m.userId]} mine={m.userId === session.userId} />
          </Fragment>
        );
      })}
    </div>
  );
}

function Message({ m, user, mine }: { m: ChatMessage; user?: PublicUser; mine: boolean }) {
  const body = (
    <>
      {m.text && <div className={`px-3.5 py-2.5 leading-[1.55] whitespace-pre-wrap wrap-anywhere ${mine ? 'rounded-[14px_4px_14px_14px] bg-bubble-mine' : 'rounded-[4px_14px_14px_14px] bg-bubble'}`}>{m.text}</div>}
      {m.file && (
        <div className="flex w-[280px] max-w-full items-center gap-3 rounded-xl border border-line bg-surface p-3">
          <span className="flex h-10 w-9 flex-none items-center justify-center rounded-lg bg-chip text-accent">
            <Icon name="file" size={20} />
          </span>
          <div className="min-w-0">
            <a className="font-semibold underline wrap-anywhere" href={`/files/${m.file.id}`} download={m.file.name}>
              {m.file.name}
            </a>
            <div className={SUB}>{fmtSize(m.file.size)}</div>
          </div>
        </div>
      )}
    </>
  );
  if (mine) {
    return (
      <div className="flex max-w-[min(480px,85%)] flex-col items-end gap-1 self-end">
        <div className="text-xs text-faint">{fmtTime(m.at)}</div>
        {body}
      </div>
    );
  }
  return (
    <div className="flex max-w-[min(520px,90%)] items-start gap-2.5">
      <Avatar user={user} size={34} />
      <div className="flex min-w-0 flex-col gap-1">
        <div className="text-[13px]">
          <b>{user?.name ?? '나간 사용자'}</b>
          <span className="ml-1.5 text-xs text-faint">{fmtTime(m.at)}</span>
        </div>
        {body}
      </div>
    </div>
  );
}
