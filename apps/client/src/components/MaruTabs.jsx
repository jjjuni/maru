import { Icon } from './Icon.jsx';
import { TRACK, tab } from './ui.js';

export function MaruTabs({ marus, current, unread, onSelect, onAdd }) {
  return (
    <nav className={`${TRACK} flex-wrap`} aria-label="내 마루">
      {marus.map((m) => {
        const on = m.id === current.id;
        return (
          <button key={m.id} className={tab(on)} aria-current={on || undefined} onClick={() => onSelect(m.id)}>
            {m.name}
            {!on && m.texts.some((c) => unread[c.id]) && <span className="ml-1.5 size-1.5 rounded-full bg-danger" role="img" aria-label="새 소식" />}
          </button>
        );
      })}
      <button className="flex size-9 items-center justify-center rounded-[9px] text-ink-2" aria-label="새 마루 만들기 또는 참가" onClick={onAdd}>
        <Icon name="plus" />
      </button>
    </nav>
  );
}
