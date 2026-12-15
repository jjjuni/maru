import { useRef, useState } from 'react';
import { socket } from '../socket.js';
import { MAX_FILE } from '../lib/format.js';
import { Icon } from './Icon.jsx';

export function Composer({ channel }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef();
  // Text clears at once so the next message can be typed while this one is in flight; files block the attach button.
  const send = async (file) => {
    const t = file ? '' : text;
    if (!t.trim() && !file) return;
    if (file) setBusy(true);
    else setText('');
    const res = await socket.emitWithAck('message:send', { channelId: channel.id, text: t, file });
    if (file) setBusy(false);
    if (res.error) {
      if (t) setText((cur) => cur || t);
      alert(res.error);
    }
  };
  const pick = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > MAX_FILE) return alert('파일은 10MB까지 올릴 수 있어요');
    send({ name: f.name, data: await f.arrayBuffer() });
  };
  return (
    <form
      className="flex min-h-[52px] items-center gap-2.5 rounded-[14px] border border-line-2 bg-white pr-2 pl-3.5 focus-within:border-accent"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <label htmlFor="msg" className="sr-only">
        메시지 입력
      </label>
      <input id="msg" className="h-12 min-w-0 flex-1 bg-transparent text-ink outline-none" value={text} maxLength={2000} placeholder={`#${channel.name}에 메시지 보내기`} autoComplete="off" onChange={(e) => setText(e.target.value)} />
      <input ref={fileRef} type="file" hidden onChange={pick} />
      <button type="button" className="flex size-9 items-center justify-center rounded-[10px] text-muted disabled:opacity-60" aria-label="파일 첨부" disabled={busy} onClick={() => fileRef.current.click()}>
        <Icon name="clip" />
      </button>
      <button className="flex size-9 items-center justify-center rounded-[10px] bg-accent text-surface" aria-label="보내기">
        <Icon name="send" />
      </button>
    </form>
  );
}
