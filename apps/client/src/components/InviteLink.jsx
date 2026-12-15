import { useId, useState } from 'react';

export function InviteLink({ link }) {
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
