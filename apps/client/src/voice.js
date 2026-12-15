// P2P mesh voice: one RTCPeerConnection per other participant, signaled over Socket.IO.
// Uses the "perfect negotiation" pattern so screen-share renegotiation and offer glare just work.

// shortcut: STUN only, no TURN — peers behind strict NAT/firewalls won't connect; add a TURN server before real use.
const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];
// shortcut: fixed loudness threshold, no per-mic calibration; add a sensitivity setting if speaking detection misfires.
const SPEAKING_RMS = 0.03;

export class Voice {
  roomId = null;
  muted = false;
  deafened = false;
  mic = null;
  screen = null;
  onChange = () => {}; // set by the UI
  peers = new Map(); // socketId -> { pc, polite, making, ignore, queue, send, audio, screen, screenSender }

  constructor(socket) {
    this.socket = socket;
    socket.on('signal', ({ from, data }) => {
      if (!this.roomId) return;
      const p = this.peer(from);
      // Serialize per peer: a candidate must not be applied before its description.
      p.queue = p.queue.then(() => this.handle(p, data)).catch((e) => console.warn('signal', e));
    });
    socket.on('disconnect', () => this.leave(false));
  }

  async join(roomId) {
    if (this.roomId) this.leave();
    this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const res = await this.socket.emitWithAck('voice:join', { roomId });
    if (res.error) {
      this.mic.getTracks().forEach((t) => t.stop());
      throw new Error(res.error);
    }
    this.roomId = roomId;
    this.muted = false;
    this.deafened = false;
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
    this.ctx?.close();
    this.roomId = null;
    if (notify) this.socket.emit('voice:leave');
    this.onChange();
  }

  // Called with every server state: drop peers that left, or ourselves if the server dropped us.
  onState(state) {
    if (!this.roomId) return;
    const room = state.marus.flatMap((m) => m.voices).find((v) => v.id === this.roomId);
    const sids = room?.people.map((p) => p.sid) ?? [];
    if (!sids.includes(this.socket.id)) return this.leave(false);
    for (const [sid, p] of this.peers) {
      if (!sids.includes(sid)) {
        this.close(p);
        this.peers.delete(sid);
      }
    }
  }

  peer(sid) {
    let p = this.peers.get(sid);
    if (p) return p;
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const send = (data) => this.socket.emit('signal', { to: sid, data });
    p = { pc, send, polite: this.socket.id > sid, making: false, ignore: false, queue: Promise.resolve(), audio: new Audio(), screen: null, screenSender: null };
    p.audio.autoplay = true;
    p.audio.muted = this.deafened;
    this.peers.set(sid, p);

    pc.onicecandidate = ({ candidate }) => candidate && send({ candidate });
    pc.onnegotiationneeded = async () => {
      try {
        p.making = true;
        await pc.setLocalDescription();
        send({ description: pc.localDescription });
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
      } else {
        p.screen = stream;
      }
      this.onChange();
    };

    this.mic.getTracks().forEach((t) => pc.addTrack(t, this.mic));
    if (this.screen) p.screenSender = pc.addTrack(this.screen.getVideoTracks()[0], this.screen);
    return p;
  }

  async handle(p, { description, candidate }) {
    const { pc } = p;
    if (description) {
      const collision = description.type === 'offer' && (p.making || pc.signalingState !== 'stable');
      p.ignore = !p.polite && collision;
      if (p.ignore) return;
      await pc.setRemoteDescription(description);
      if (description.type === 'offer') {
        await pc.setLocalDescription();
        p.send({ description: pc.localDescription });
      }
    } else if (candidate) {
      try {
        await pc.addIceCandidate(candidate);
      } catch (e) {
        if (!p.ignore) throw e;
      }
    }
  }

  close(p) {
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

  setMic(muted, deafened) {
    this.muted = muted;
    this.deafened = deafened;
    this.mic.getAudioTracks().forEach((t) => (t.enabled = !muted));
    for (const p of this.peers.values()) p.audio.muted = deafened;
    this.socket.emit('voice:update', { muted, deafened });
    this.onChange();
  }

  async toggleScreen() {
    if (this.screen) return this.stopScreen();
    const s = await navigator.mediaDevices.getDisplayMedia({ video: true });
    if (!this.roomId) return s.getTracks().forEach((t) => t.stop());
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

  watchSpeaking() {
    this.ctx = new AudioContext();
    const analyser = this.ctx.createAnalyser();
    analyser.fftSize = 512;
    this.ctx.createMediaStreamSource(this.mic).connect(analyser);
    const buf = new Uint8Array(analyser.fftSize);
    let lastLoud = 0;
    this.speaking = false;
    this.timer = setInterval(() => {
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += ((v - 128) / 128) ** 2;
      if (!this.muted && Math.sqrt(sum / buf.length) > SPEAKING_RMS) lastLoud = Date.now();
      const speaking = Date.now() - lastLoud < 400; // hold briefly so the ring doesn't flicker between words
      if (speaking !== this.speaking) {
        this.speaking = speaking;
        this.socket.emit('voice:update', { speaking });
      }
    }, 100);
  }
}
