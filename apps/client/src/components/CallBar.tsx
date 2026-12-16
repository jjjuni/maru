import type { VoiceRoom } from '@maru/shared';
import { voice } from '../socket.ts';
import { Icon } from './Icon.tsx';

const OFF = 'bg-call-off text-call-off-text';
const roundBtn = (state: string | false | null) => `flex size-10 items-center justify-center rounded-full ${state || 'bg-call'}`;

// Phones' browsers can't capture the screen, so the button only appears where it works.
const canShare = !!navigator.mediaDevices?.getDisplayMedia;

export function CallBar({ room }: { room: VoiceRoom }) {
  const share = () => voice.toggleScreen().catch((e: Error) => e.name !== 'NotAllowedError' && alert(`화면 공유를 시작할 수 없어요: ${e.message}`));
  return (
    <div className="flex flex-wrap items-center gap-1.5 self-center rounded-[28px] bg-ink py-1.5 pr-1.5 pl-4 text-surface" role="region" aria-label="음성 연결">
      <span className="size-2 rounded-full bg-live-dot" />
      <span className="mr-2 text-[13px] font-semibold max-sm:sr-only">
        {room.name}에 연결됨 · {room.people.length}명
      </span>
      <button className={roundBtn(voice.muted && OFF)} aria-label={voice.muted ? '마이크 켜기' : '마이크 끄기'} onClick={() => voice.toggleMute()}>
        <Icon name={voice.muted ? 'micOff' : 'mic'} />
      </button>
      <button className={roundBtn(voice.deafened && OFF)} aria-label={voice.deafened ? '소리 켜기' : '소리 끄기'} onClick={() => voice.toggleDeafen()}>
        <Icon name={voice.deafened ? 'headOff' : 'head'} />
      </button>
      {canShare && (
        <button className={roundBtn(voice.screen && 'bg-live')} aria-label={voice.screen ? '화면 공유 중지' : '화면 공유'} onClick={share}>
          <Icon name="screen" />
        </button>
      )}
      <button className="h-10 rounded-full bg-danger px-4 text-[13px] font-semibold text-white" onClick={() => voice.leave()}>
        나가기
      </button>
    </div>
  );
}
