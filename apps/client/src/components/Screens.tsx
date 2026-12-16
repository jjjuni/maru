import { useEffect, useRef } from 'react';
import type { PublicUser, VoiceRoom } from '@maru/shared';
import { socket, voice } from '../socket.ts';

export function Screens({ room, users }: { room: VoiceRoom; users: Record<string, PublicUser> }) {
  const sharers = room.people.filter((p) => p.sharing);
  if (!sharers.length) return null;
  return (
    <div className="flex flex-none gap-3 overflow-x-auto px-3 pt-3 lg:px-[22px]">
      {sharers.map((p) => (
        <Video key={p.sid} stream={p.sid === socket.id ? voice.screen : voice.peers.get(p.sid)?.screen} label={`${users[p.userId]?.name ?? ''}님의 화면`} />
      ))}
    </div>
  );
}

function Video({ stream, label }: { stream?: MediaStream | null; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream ?? null;
  }, [stream]);
  return (
    <figure className="relative max-w-full flex-[1_0_320px] overflow-hidden rounded-[14px] bg-ink">
      <video className="block max-h-[38vh] w-full object-contain" ref={ref} autoPlay playsInline muted />
      <figcaption className="absolute bottom-2.5 left-2.5 rounded-[10px] bg-ink/80 px-2.5 py-[3px] text-xs text-surface">{label}</figcaption>
    </figure>
  );
}
