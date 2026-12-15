import { voice } from '../socket.js';
import { Icon } from './Icon.jsx';

export function CallBar({ room }) {
  const share = () => voice.toggleScreen().catch((e) => e.name !== 'NotAllowedError' && alert(`화면 공유를 시작할 수 없어요: ${e.message}`));
  return (
    <div className="callbar" role="region" aria-label="음성 연결">
      <span className="live" />
      <span className="call-name">
        {room.name}에 연결됨 · {room.people.length}명
      </span>
      <button className={voice.muted ? 'cb off' : 'cb'} aria-label={voice.muted ? '마이크 켜기' : '마이크 끄기'} onClick={() => voice.toggleMute()}>
        <Icon name={voice.muted ? 'micOff' : 'mic'} />
      </button>
      <button className={voice.deafened ? 'cb off' : 'cb'} aria-label={voice.deafened ? '소리 켜기' : '소리 끄기'} onClick={() => voice.toggleDeafen()}>
        <Icon name={voice.deafened ? 'headOff' : 'head'} />
      </button>
      <button className={voice.screen ? 'cb on' : 'cb'} aria-label={voice.screen ? '화면 공유 중지' : '화면 공유'} onClick={share}>
        <Icon name="screen" />
      </button>
      <button className="leave" onClick={() => voice.leave()}>
        나가기
      </button>
    </div>
  );
}
