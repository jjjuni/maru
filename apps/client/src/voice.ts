import type { Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents, SignalData, State } from '@maru/shared';

// P2P mesh voice: one RTCPeerConnection per other participant, signaled over Socket.IO.
// Uses the "perfect negotiation" pattern so screen-share renegotiation and offer glare just work.

// shortcut: STUN only, no TURN — peers behind strict NAT/firewalls won't connect; add a TURN server before real use.
const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];
// shortcut: fixed loudness threshold, no per-mic calibration; add a sensitivity setting if speaking detection misfires.
const SPEAKING_RMS = 0.03;

type MaruSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
interface Peer {
  pc: RTCPeerConnection;
  send: (data: SignalData) => void;
  polite: boolean; // perfect negotiation: the polite side yields on offer collisions
  making: boolean;
  ignore: boolean;
  queue: Promise<void>;
  audio: HTMLAudioElement;
  screen: MediaStream | null; // their screen share, if any
  screenSender: RTCRtpSender | null; // our screen track on this connection
}

export class Voice {
  roomId: string | null = null;
  muted = false;
  deafened = false;
  speaking = new Set<string>(); // socket ids heard talking right now, ourselves included
  mic: MediaStream | null = null;
  screen: MediaStream | null = null;
  onChange = () => {}; // set by the UI
  peers = new Map<string, Peer>(); // by socket id
  private socket: MaruSocket;
  private ctx?: AudioContext;
  private timer?: ReturnType<typeof setInterval>;
  private meters = new Map<string, { analyser: AnalyserNode; lastLoud: number }>(); // by socket id

  constructor(socket: MaruSocket) {
    this.socket = socket;
    socket.on('signal', ({ from, data }) => {
      if (!this.roomId) return;
      const p = this.peer(from);
      // Serialize per peer: a candidate must not be applied before its description.
      p.queue = p.queue.then(() => this.handle(p, data)).catch((e) => console.warn('signal', e));
    });
    socket.on('disconnect', () => this.leave(false));
  }

  async join(roomId: string) {
    if (this.roomId) this.leave();
    // Made before the first await, while the tap on "들어가기" still counts: phones keep an AudioContext created
    // later suspended, so speaking detection there heard nothing.
    const ctx = new AudioContext();
    void ctx.resume();
    try {
      this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      void ctx.close();
      throw e;
    }
    const res = await this.socket.emitWithAck('voice:join', { roomId });
    if ('error' in res) {
      this.mic.getTracks().forEach((t) => t.stop());
      void ctx.close();
      throw new Error(res.error);
    }
    this.roomId = roomId;
    this.muted = false;
    this.deafened = false;
    this.ctx = ctx;
    this.meter(this.socket.id!, this.mic);
    this.watchSpeaking();
    // The newcomer offers to everyone already in the room; they create their side on the first signal.
    res.peers.forEach((sid) => this.peer(sid));
    this.onChange();
  }

  leave(notify = true) {
    if (!this.roomId) return;
    this.stopScreen();
    for (const p of this.peers.values()) this.close(p);
    this.peers.clear();
    this.mic?.getTracks().forEach((t) => t.stop());
    clearInterval(this.timer);
    void this.ctx?.close();
    this.ctx = undefined;
    this.meters.clear();
    this.speaking.clear();
    this.roomId = null;
    if (notify) this.socket.emit('voice:leave');
    this.onChange();
  }

  // Called with every server state: drop peers that left, or ourselves if the server dropped us.
  onState(state: State) {
    if (!this.roomId) return;
    const room = state.marus.flatMap((m) => m.voices).find((v) => v.id === this.roomId);
    const sids = room?.people.map((p) => p.sid) ?? [];
    if (!sids.includes(this.socket.id ?? '')) return this.leave(false);
    for (const [sid, p] of this.peers) {
      if (!sids.includes(sid)) {
        this.close(p);
        this.peers.delete(sid);
        this.meters.delete(sid);
        this.speaking.delete(sid);
      }
    }
  }

  peer(sid: string) {
    const existing = this.peers.get(sid);
    if (existing) return existing;
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const send = (data: SignalData) => this.socket.emit('signal', { to: sid, data });
    const p: Peer = { pc, send, polite: (this.socket.id ?? '') > sid, making: false, ignore: false, queue: Promise.resolve(), audio: new Audio(), screen: null, screenSender: null };
    p.audio.autoplay = true;
    p.audio.muted = this.deafened;
    this.peers.set(sid, p);

    pc.onicecandidate = ({ candidate }) => candidate && send({ candidate: candidate.toJSON() });
    pc.onnegotiationneeded = async () => {
      try {
        p.making = true;
        await pc.setLocalDescription();
        send({ description: pc.localDescription!.toJSON() });
      } catch (e) {
        console.warn('negotiation', e);
      } finally {
        p.making = false;
      }
    };
    pc.ontrack = ({ track, streams }) => {
      const stream = streams[0] ?? new MediaStream([track]);
      if (track.kind === 'audio') {
        p.audio.srcObject = stream;
        p.audio.play().catch(() => {});
        this.meter(sid, stream);
      } else {
        p.screen = stream;
      }
      this.onChange();
    };

    const mic = this.mic!; // peers exist only while in a room, which requires the mic
    mic.getTracks().forEach((t) => pc.addTrack(t, mic));
    if (this.screen) p.screenSender = pc.addTrack(this.screen.getVideoTracks()[0], this.screen);
    return p;
  }

  async handle(p: Peer, { description, candidate }: SignalData) {
    const { pc } = p;
    if (description) {
      const collision = description.type === 'offer' && (p.making || pc.signalingState !== 'stable');
      p.ignore = !p.polite && collision;
      if (p.ignore) return;
      await pc.setRemoteDescription(description);
      if (description.type === 'offer') {
        await pc.setLocalDescription();
        p.send({ description: pc.localDescription!.toJSON() });
      }
    } else if (candidate) {
      try {
        await pc.addIceCandidate(candidate);
      } catch (e) {
        if (!p.ignore) throw e;
      }
    }
  }

  close(p: Peer) {
    p.pc.close();
    p.audio.srcObject = null;
  }

  toggleMute() {
    this.setMic(!this.muted, this.muted ? false : this.deafened);
  }

  toggleDeafen() {
    // Deafening also mutes the mic; undeafening turns both back on.
    this.setMic(!this.deafened, !this.deafened);
  }

  setMic(muted: boolean, deafened: boolean) {
    this.muted = muted;
    this.deafened = deafened;
    this.mic?.getAudioTracks().forEach((t) => (t.enabled = !muted));
    for (const p of this.peers.values()) p.audio.muted = deafened;
    this.socket.emit('voice:update', { muted, deafened });
    this.onChange();
  }

  async toggleScreen() {
    if (this.screen) return this.stopScreen();
    const s = await navigator.mediaDevices.getDisplayMedia({ video: true });
    if (!this.roomId) return void s.getTracks().forEach((t) => t.stop());
    this.screen = s;
    const track = s.getVideoTracks()[0];
    track.onended = () => this.stopScreen(); // browser's own "stop sharing" button
    for (const p of this.peers.values()) p.screenSender = p.pc.addTrack(track, s);
    this.socket.emit('voice:update', { sharing: true });
    this.onChange();
  }

  stopScreen() {
    if (!this.screen) return;
    this.screen.getTracks().forEach((t) => t.stop());
    for (const p of this.peers.values()) {
      if (p.screenSender) p.pc.removeTrack(p.screenSender);
      p.screenSender = null;
    }
    this.screen = null;
    this.socket.emit('voice:update', { sharing: false });
    this.onChange();
  }

  private meter(sid: string, stream: MediaStream) {
    if (!this.ctx) return;
    const analyser = this.ctx.createAnalyser();
    analyser.fftSize = 512;
    this.ctx.createMediaStreamSource(stream).connect(analyser);
    this.meters.set(sid, { analyser, lastLoud: 0 });
  }

  // Who is speaking, judged from the audio this browser actually has: our mic, and what each peer sends us.
  // Measuring peers here means their ring shows even when their own device can't measure itself.
  private watchSpeaking() {
    const buf = new Uint8Array(512);
    this.timer = setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const [sid, m] of this.meters) {
        m.analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += ((v - 128) / 128) ** 2;
        if (Math.sqrt(sum / buf.length) > SPEAKING_RMS) m.lastLoud = now;
        const on = now - m.lastLoud < 400; // hold briefly so the ring doesn't flicker between words
        if (on === this.speaking.has(sid)) continue;
        if (on) this.speaking.add(sid);
        else this.speaking.delete(sid);
        changed = true;
        // Our own voice also goes to the server, so people outside the room see the ring too.
        if (sid === this.socket.id) this.socket.emit('voice:update', { speaking: on });
      }
      if (changed) this.onChange();
    }, 100);
  }
}
