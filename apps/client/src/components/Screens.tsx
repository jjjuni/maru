import { useEffect, useReducer, useRef, useState } from 'react';
import type { PublicUser, VoicePerson, VoiceRoom } from '@maru/shared';
import { socket, voice } from '../socket.ts';
import { Icon } from './Icon.tsx';
import { OUTLINE, TRACK, tab } from './ui.ts';

// Screen shares in the current voice room: one shown large, tabs to switch when several people share,
// and a pop-out window per share.
export function Screens({ room, users }: { room: VoiceRoom; users: Record<string, PublicUser> }) {
  const [pick, setPick] = useState<string | null>(null);
  const popups = useRef(new Map<string, Window>()); // sid -> its pop-out window
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const sharers = room.people.filter((p) => p.sharing);
  const isMine = (p: VoicePerson) => p.sid === socket.id;
  const streamOf = (p: VoicePerson) => (isMine(p) ? voice.screen : voice.peers.get(p.sid)?.screen);
  const label = (p: VoicePerson) => (isMine(p) ? '내 화면 · 공유 중' : `${users[p.userId]?.name ?? ''}님의 화면`);

  // Pop-outs follow their share: closed when it ends, switched over if the stream is replaced.
  useEffect(() => {
    for (const [sid, w] of popups.current) {
      const p = sharers.find((x) => x.sid === sid);
      const stream = p && streamOf(p);
      if (!stream) w.close();
      else {
        const v = w.document.querySelector('video');
        if (v && v.srcObject !== stream) v.srcObject = stream;
      }
    }
  });
  // Leaving the call unmounts this: take the windows with it.
  useEffect(() => {
    const open = popups.current;
    return () => open.forEach((w) => w.close());
  }, []);

  if (!sharers.length) return null;
  // Someone else's screen first: your own share is rarely what you want to watch.
  const shown = sharers.find((p) => p.sid === pick) ?? sharers.find((p) => !isMine(p)) ?? sharers[0];
  const popup = popups.current.get(shown.sid);

  const popOut = (p: VoicePerson) => {
    const existing = popups.current.get(p.sid);
    if (existing) return existing.focus();
    const w = window.open('', `maru-screen-${p.sid}`, 'popup,width=1280,height=760');
    if (!w) return alert('팝업이 차단됐어요. 주소창에서 이 사이트의 팝업을 허용해 주세요.');
    w.document.title = `${label(p)} - 마루`;
    w.document.body.style.cssText = 'margin:0;background:#2a241c';
    const v = w.document.createElement('video');
    v.autoplay = v.muted = v.playsInline = true;
    v.style.cssText = 'display:block;width:100vw;height:100vh;object-fit:contain';
    v.srcObject = streamOf(p) ?? null;
    w.document.body.replaceChildren(v);
    w.addEventListener('pagehide', () => {
      popups.current.delete(p.sid);
      rerender();
    });
    popups.current.set(p.sid, w);
    rerender();
  };

  return (
    <div className="flex flex-none flex-col gap-2 px-3 pt-3 lg:px-[22px]">
      <div className="flex items-center gap-2">
        {sharers.length > 1 ? (
          <div className={`${TRACK} min-w-0 overflow-x-auto`} role="tablist" aria-label="공유 중인 화면">
            {sharers.map((p) => (
              <button key={p.sid} role="tab" aria-selected={p === shown} className={`${tab(p === shown)} h-8 flex-none text-[13px] whitespace-nowrap`} onClick={() => setPick(p.sid)}>
                {label(p)}
              </button>
            ))}
          </div>
        ) : (
          <span className="truncate text-[13px] font-semibold">{label(shown)}</span>
        )}
        {/* Phones open this as a tab, which sends the call page to the background: keep it to mouse devices. */}
        <button className={`ml-auto flex-none pointer-coarse:hidden ${OUTLINE}`} aria-label={`${label(shown)} 새 창으로 보기`} onClick={() => popOut(shown)}>
          <Icon name="popout" size={16} />새 창
        </button>
      </div>
      {popup ? (
        <div className="flex items-center justify-between gap-3 rounded-[14px] border border-line bg-surface-2 px-4 py-2.5 text-[13px] text-muted">
          새 창에서 보는 중이에요
          <button className="font-semibold text-accent" onClick={() => popup.close()}>
            여기서 보기
          </button>
        </div>
      ) : (
        <Video stream={streamOf(shown)} label={label(shown)} />
      )}
    </div>
  );
}

function Video({ stream, label }: { stream?: MediaStream | null; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream ?? null;
  }, [stream]);
  return <video className="block max-h-[38vh] w-full rounded-[14px] bg-ink object-contain" ref={ref} autoPlay playsInline muted aria-label={label} />;
}
