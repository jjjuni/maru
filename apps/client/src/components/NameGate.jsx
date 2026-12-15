import { useState } from 'react';
import { Logo } from './Logo.jsx';

const inviteFromUrl = new URLSearchParams(location.search).get('invite');

export function NameGate({ onDone }) {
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
