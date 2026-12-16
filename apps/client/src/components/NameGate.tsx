import { useState, type FormEvent } from 'react';
import { Logo } from './Logo.tsx';
import { FIELD, LABEL, PRIMARY } from './ui.ts';

const inviteFromUrl = new URLSearchParams(location.search).get('invite');

export function NameGate({ onDone }: { onDone: (name: string) => void }) {
  const [v, setV] = useState(localStorage.maruName ?? '');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = v.trim();
    if (!n) return;
    localStorage.maruName = n;
    onDone(n);
  };
  return (
    <form className="mx-auto mt-[18vh] flex max-w-[360px] px-4 flex-col items-center gap-3" onSubmit={submit}>
      <Logo size={64} />
      <h1 className="mt-2 mb-3 text-xl font-bold">{inviteFromUrl ? '마루에 초대받았어요' : '마루에 오신 걸 환영해요'}</h1>
      <label htmlFor="nick" className={`self-start ${LABEL}`}>닉네임</label>
      <input id="nick" className={FIELD} value={v} maxLength={20} autoFocus onChange={(e) => setV(e.target.value)} />
      <button className={`w-full ${PRIMARY}`} disabled={!v.trim()}>
        {inviteFromUrl ? '마루 들어가기' : '시작하기'}
      </button>
    </form>
  );
}
