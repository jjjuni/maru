import { useId, useState } from 'react';
import { FIELD, LABEL, PRIMARY, SUB } from './ui.ts';

export function InviteLink({ link }: { link: string }) {
  const id = useId();
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard?.writeText(link).then(
      () => setCopied(true),
      () => {},
    );
  return (
    <div className="flex w-full flex-col gap-2">
      <label htmlFor={id} className={LABEL}>
        초대 링크
      </label>
      <div className="flex gap-2">
        <input id={id} className={FIELD} value={link} readOnly onFocus={(e) => e.target.select()} />
        <button type="button" className={`flex-none px-[18px] ${PRIMARY}`} onClick={copy}>
          {copied ? '복사됐어요' : '복사'}
        </button>
      </div>
      <p className={SUB}>링크를 받은 사람만 이 마루에 들어올 수 있어요. 모두 나가면 마루는 사라져요.</p>
    </div>
  );
}
