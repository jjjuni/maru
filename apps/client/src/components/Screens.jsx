import { useEffect, useRef } from 'react';
import { socket, voice } from '../socket.js';

export function Screens({ room, users }) {
  const sharers = room.people.filter((p) => p.sharing);
  if (!sharers.length) return null;
  return (
    <div className="screens">
      {sharers.map((p) => (
        <Video key={p.sid} stream={p.sid === socket.id ? voice.screen : voice.peers.get(p.sid)?.screen} label={`${users[p.userId]?.name ?? ''}님의 화면`} />
      ))}
    </div>
  );
}

function Video({ stream, label }) {
  const ref = useRef();
  useEffect(() => {
    ref.current.srcObject = stream ?? null;
  }, [stream]);
  return (
    <figure className="screen">
      <video ref={ref} autoPlay playsInline muted />
      <figcaption>{label}</figcaption>
    </figure>
  );
}
