// Types shared by client and server: the data the server sends, and every Socket.IO event in both directions.
// Types only (no runtime code), so both sides use `import type` and nothing ships.

export type Status = 'online' | 'away' | 'offline';

export interface PublicUser {
  id: string;
  name: string;
  color: string;
  status: Status;
}

export interface TextChannel {
  id: string;
  name: string;
  desc: string;
}

export interface VoicePerson {
  sid: string; // socket id: one person can be in a room from one tab
  userId: string;
  muted: boolean;
  deafened: boolean;
  speaking: boolean;
  sharing: boolean;
}

export interface VoiceRoom {
  id: string;
  name: string;
  people: VoicePerson[];
}

export interface Maru {
  id: string;
  name: string;
  invite: string;
  members: string[];
  texts: TextChannel[];
  voices: VoiceRoom[];
}

export interface FileInfo {
  id: string;
  name: string;
  size: number;
}

export interface ChatMessage {
  id: string;
  userId: string;
  text: string;
  file?: FileInfo;
  at: number;
}

// What one user can see: their marus and the people in them.
export interface State {
  marus: Maru[];
  users: Record<string, PublicUser>;
}

export type MessageMap = Record<string, ChatMessage[]>; // text channel id -> messages

// WebRTC signaling payload, shaped like the browser's RTCSessionDescriptionInit / RTCIceCandidateInit.
export interface SignalData {
  description?: { type: 'offer' | 'answer' | 'pranswer' | 'rollback'; sdp?: string };
  candidate?: { candidate?: string; sdpMid?: string | null; sdpMLineIndex?: number | null; usernameFragment?: string | null };
}

export type VoicePatch = Partial<Pick<VoicePerson, 'muted' | 'deafened' | 'speaking' | 'sharing'>>;

export interface Fail {
  error: string;
}
type Ack<T> = (res: T | Fail) => void;

export interface ClientToServerEvents {
  hello: (d: { token?: string; name: string }, ack: Ack<{ token: string; userId: string; state: State; messages: MessageMap }>) => void;
  'maru:create': (d: { name: string }, ack: Ack<{ maruId: string; messages: MessageMap }>) => void;
  'maru:join': (d: { invite: string }, ack: Ack<{ maruId: string; messages: MessageMap }>) => void;
  'text:create': (d: { maruId: string; name: string }, ack: Ack<{ channelId: string }>) => void;
  'voice:create': (d: { maruId: string; name: string }, ack: Ack<{ ok: true }>) => void;
  'message:send': (d: { channelId: string; text?: string; file?: { name: string; data: ArrayBuffer | Uint8Array } }, ack: Ack<{ ok: true }>) => void;
  'voice:join': (d: { roomId: string }, ack: Ack<{ peers: string[] }>) => void;
  'voice:leave': () => void;
  'voice:update': (patch: VoicePatch) => void;
  status: (d: { away: boolean }) => void;
  signal: (d: { to: string; data: SignalData }) => void;
}

export interface ServerToClientEvents {
  state: (s: State) => void;
  message: (d: { channelId: string; message: ChatMessage }) => void;
  signal: (d: { from: string; data: SignalData }) => void;
}
