import type { Maru } from '@maru/shared';
import { Icon } from './Icon.tsx';
import { TRACK, tab } from './ui.ts';

interface Props {
  marus: Maru[];
  current: Maru;
  unread: Record<string, number>;
  onSelect: (maruId: string) => void;
  onAdd: () => void;
}

export function MaruTabs({ marus, current, unread, onSelect, onAdd }: Props) {
  return (
    <nav className={`${TRACK} min-w-0 overflow-x-auto`} aria-label="내 마루">
      {marus.map((m) => {
        const on = m.id === current.id;
        return (
          <button key={m.id} className={`${tab(on)} flex-none whitespace-nowrap`} aria-current={on || undefined} onClick={() => onSelect(m.id)}>
            {m.name}
            {!on && m.texts.some((c) => unread[c.id]) && <span className="ml-1.5 size-1.5 rounded-full bg-danger" role="img" aria-label="새 소식" />}
          </button>
        );
      })}
      <button className="flex size-9 flex-none items-center justify-center rounded-[9px] text-ink-2" aria-label="새 마루 만들기 또는 참가" onClick={onAdd}>
        <Icon name="plus" />
      </button>
    </nav>
  );
}
