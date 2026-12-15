import { Icon } from './Icon.jsx';

export function MaruTabs({ marus, current, unread, onSelect, onAdd }) {
  return (
    <nav className="tabs" aria-label="내 마루">
      {marus.map((m) => {
        const on = m.id === current.id;
        return (
          <button key={m.id} className={on ? 'tab on' : 'tab'} aria-current={on || undefined} onClick={() => onSelect(m.id)}>
            {m.name}
            {!on && m.texts.some((c) => unread[c.id]) && <span className="dot" role="img" aria-label="새 소식" />}
          </button>
        );
      })}
      <button className="tab icon" aria-label="새 마루 만들기 또는 참가" onClick={onAdd}>
        <Icon name="plus" />
      </button>
    </nav>
  );
}
