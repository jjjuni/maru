import { Fragment, useEffect, useRef } from 'react';
import { session } from '../socket.js';
import { fmtDay, fmtSize, fmtTime } from '../lib/format.js';
import { Avatar } from './Avatar.jsx';
import { Icon } from './Icon.jsx';

export function Messages({ list, users }) {
  const ref = useRef();
  useEffect(() => {
    ref.current.scrollTop = ref.current.scrollHeight;
  }, [list]);
  return (
    <div className="msgs" ref={ref}>
      {list.length === 0 && <div className="no-msgs">아직 메시지가 없어요. 첫 메시지를 남겨보세요.</div>}
      {list.map((m, i) => {
        const day = fmtDay(m.at);
        return (
          <Fragment key={m.id}>
            {(i === 0 || fmtDay(list[i - 1].at) !== day) && <div className="day">{day}</div>}
            <Message m={m} user={users[m.userId]} mine={m.userId === session.userId} />
          </Fragment>
        );
      })}
    </div>
  );
}

function Message({ m, user, mine }) {
  const body = (
    <>
      {m.text && <div className="bubble">{m.text}</div>}
      {m.file && (
        <div className="file">
          <span className="file-icon">
            <Icon name="file" size={20} />
          </span>
          <div>
            <a href={`/files/${m.file.id}`} download={m.file.name}>
              {m.file.name}
            </a>
            <div className="sub">{fmtSize(m.file.size)}</div>
          </div>
        </div>
      )}
    </>
  );
  if (mine) {
    return (
      <div className="msg mine">
        <div className="time">{fmtTime(m.at)}</div>
        {body}
      </div>
    );
  }
  return (
    <div className="msg">
      <Avatar user={user} size={34} />
      <div className="msg-body">
        <div className="meta">
          <b>{user?.name ?? '나간 사용자'}</b>
          <span className="time">{fmtTime(m.at)}</span>
        </div>
        {body}
      </div>
    </div>
  );
}
