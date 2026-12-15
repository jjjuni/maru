import { session, socket, voice } from '../socket.js';
import { STATUS } from '../lib/format.js';
import { Avatar } from './Avatar.jsx';
import { Icon } from './Icon.jsx';

export function VoicePanel({ maru, members, onJoin, onCreate }) {
  const inVoice = new Set(maru.voices.flatMap((v) => v.people.map((p) => p.userId)));
  const order = { online: 0, away: 1, offline: 2 };
  const others = members.filter((u) => !inVoice.has(u.id)).sort((a, b) => order[a.status] - order[b.status]);
  const byId = Object.fromEntries(members.map((u) => [u.id, u]));
  return (
    <aside className="right" aria-label="음성채팅">
      <div className="right-head">
        <h2>음성채팅</h2>
        <button className="mini" aria-label="음성채팅 추가" onClick={onCreate}>
          <Icon name="plus" />
        </button>
      </div>
      {maru.voices.map((v) => {
        const mine = v.id === voice.roomId;
        const n = v.people.length;
        return (
          <section key={v.id} className={mine ? 'vcard on' : n ? 'vcard' : 'vcard empty'} aria-label={v.name}>
            <div className="vhead">
              <b>{v.name}</b>
              <span className={n ? 'talking' : 'sub'}>{n ? `대화 중 · ${n}명` : '비어 있음'}</span>
            </div>
            {n > 0 && (
              <div className="people">
                {v.people.map((p) => (
                  <Person key={p.sid} p={p} user={byId[p.userId]} me={p.sid === socket.id} />
                ))}
              </div>
            )}
            {!mine && (
              <button className="enter" onClick={() => onJoin(v.id)}>
                들어가기
              </button>
            )}
          </section>
        );
      })}
      <div className="members">
        <div className="section">멤버</div>
        {others.map((u) => (
          <div key={u.id} className={u.status === 'offline' ? 'member off' : 'member'}>
            <Avatar user={u} size={28} />
            <span className="member-name">
              {u.name}
              {u.id === session.userId && ' (나)'}
            </span>
            <span className="sub">{STATUS[u.status]}</span>
          </div>
        ))}
      </div>
    </aside>
  );
}

function Person({ p, user, me }) {
  const badge = p.deafened ? ['headOff', '소리 꺼짐'] : p.muted ? ['micOff', '마이크 꺼짐'] : null;
  return (
    <div className="person">
      <span className={p.speaking && !p.muted ? 'avatar-wrap speaking' : 'avatar-wrap'}>
        <Avatar user={user} size={52} />
        {badge && (
          <span className="mute-badge" role="img" aria-label={badge[1]}>
            <Icon name={badge[0]} size={13} />
          </span>
        )}
      </span>
      <span className="person-name">
        {user?.name}
        {me && ' (나)'}
        {p.sharing && <span className="sub"> · 화면 공유</span>}
      </span>
    </div>
  );
}
