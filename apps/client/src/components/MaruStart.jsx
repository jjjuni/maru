import { useState } from 'react';
import { socket } from '../socket.js';
import { inviteCode } from '../lib/format.js';
import { NameForm } from './NameForm.jsx';
import { TRACK, tab } from './ui.js';

export function MaruStart({ onEnter, error }) {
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
