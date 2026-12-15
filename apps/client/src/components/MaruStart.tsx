import { useState } from 'react';
import type { MessageMap } from '@maru/shared';
import { socket } from '../socket.ts';
import { inviteCode } from '../lib/format.ts';
import { NameForm } from './NameForm.tsx';
import { TRACK, tab } from './ui.ts';

export interface Entered {
  maruId: string;
  messages?: MessageMap;
}

export function MaruStart({ onEnter, error }: { onEnter: (r: Entered) => void; error?: string | null }) {
  const [mode, setMode] = useState<'create' | 'join'>(error ? 'join' : 'create');
  const create = async (name: string) => {
    const r = await socket.emitWithAck('maru:create', { name });
    if ('error' in r) return r.error;
    onEnter(r);
  };
  const joinMaru = async (link: string) => {
    const r = await socket.emitWithAck('maru:join', { invite: inviteCode(link) });
    if ('error' in r) return r.error;
    onEnter(r);
  };
  return (
    <div className="flex w-full flex-col gap-4">
      <div className={`${TRACK} self-stretch`} role="group" aria-label="시작 방법">
        <button type="button" className={`${tab(mode === 'create')} flex-1 justify-center`} aria-pressed={mode === 'create'} onClick={() => setMode('create')}>
          마루 만들기
        </button>
        <button type="button" className={`${tab(mode === 'join')} flex-1 justify-center`} aria-pressed={mode === 'join'} onClick={() => setMode('join')}>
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
