import { Icon } from './Icon.jsx';

export function ChannelList({ maru, members, channel, unread, onSelect, onInvite, onAdd }) {
  return (
    <aside className="left" aria-label="텍스트채팅">
      <div className="maru-head">
        <div className="maru-name">{maru.name}</div>
        <div className="sub">
          멤버 {members.length}명 · {members.filter((u) => u.status !== 'offline').length}명 접속 중
        </div>
        <button className="invite-btn" onClick={onInvite}>
          <Icon name="link" size={16} />
          초대하기
        </button>
      </div>
      <div className="section">
        텍스트채팅
        <button className="mini" aria-label="텍스트채팅 추가" onClick={onAdd}>
          <Icon name="plus" size={16} />
        </button>
      </div>
      {maru.texts.map((c) => (
        <button key={c.id} className={c.id === channel.id ? 'chan on' : unread[c.id] ? 'chan new' : 'chan'} onClick={() => onSelect(c.id)}>
          <span className="hash">#</span>
          {c.name}
          {unread[c.id] > 0 && <span className="badge" aria-label={`안 읽은 메시지 ${unread[c.id]}개`}>{unread[c.id]}</span>}
        </button>
      ))}
    </aside>
  );
}
