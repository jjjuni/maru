import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Icon.tsx';
import { MINI } from './ui.ts';

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    // Native <dialog>: focus trap and Esc come for free; clicking the backdrop closes it.
    <dialog ref={ref} className="m-auto w-[420px] max-w-[calc(100vw-32px)] rounded-[18px] border border-line bg-surface p-0 text-ink shadow-[0_12px_40px_rgba(42,36,28,0.18)] backdrop:bg-ink/35" aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="flex flex-col gap-4 px-6 pt-5 pb-6">
        <div className="-mr-2 flex items-center justify-between">
          <h2 className="text-[17px] font-bold">{title}</h2>
          <button className={MINI} aria-label="닫기" onClick={() => ref.current?.close()}>
            <Icon name="x" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
