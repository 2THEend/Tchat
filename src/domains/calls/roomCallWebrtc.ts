/**
 * Tchat #21: Multi-Party WebRTC Mesh Engine for Group & Circle Room Calls
 *
 * - Real RTCPeerConnection mesh over Supabase Realtime Broadcast + Presence.
 * - Deterministic glare-free offerer rule: peer with lexicographically larger
 *   userId initiates the SDP offer when a pair meets.
 * - Supports live audio, optional camera toggle/flip, and active-speaker detection.
 */

import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
  iceCandidatePoolSize: 2,
};

interface MeshSignal {
  from: string;
  to: string;
  type: 'offer' | 'answer' | 'ice';
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

export interface RoomCallMeshCallbacks {
  onLocalStream: (stream: MediaStream | null) => void;
  onRemoteStreamsChange: (streams: Record<string, MediaStream>) => void;
  onSpeakingChange: (speakingIds: Record<string, boolean>) => void;
  onStatusChange: (status: 'connecting' | 'connected' | 'error', error?: string | null) => void;
  onFacingModeChange?: (mode: 'user' | 'environment') => void;
}

export class RoomCallMeshManager {
  private callId: string;
  private userId: string;
  private callbacks: RoomCallMeshCallbacks;
  private channel: RealtimeChannel | null = null;
  private localStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private pendingIce = new Map<string, RTCIceCandidateInit[]>();
  private remoteStreams: Record<string, MediaStream> = {};
  private speakingIds: Record<string, boolean> = {};
  private isMuted = false;
  private isCameraOn = false;
  private facingMode: 'user' | 'environment' = 'user';
  private destroyed = false;

  // Audio-level speaking detection
  private audioCtx: AudioContext | null = null;
  private analysers = new Map<string, { analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> }>();
  private speakTimer: number | null = null;

  constructor(callId: string, userId: string, callbacks: RoomCallMeshCallbacks) {
    this.callId = callId;
    this.userId = userId;
    this.callbacks = callbacks;
  }

  public async start(initialVideo: boolean): Promise<{ isCameraOn: boolean; error?: string }> {
    if (
      typeof window === 'undefined' ||
      !window.RTCPeerConnection ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      const msg = 'Your browser does not support WebRTC room calls.';
      this.callbacks.onStatusChange('error', msg);
      return { isCameraOn: false, error: msg };
    }

    this.callbacks.onStatusChange('connecting');

    let stream: MediaStream | null = null;
    let cameraGranted = false;

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: initialVideo
          ? { facingMode: this.facingMode, width: { ideal: 640 }, height: { ideal: 480 } }
          : false,
      });
      cameraGranted = initialVideo && stream.getVideoTracks().length > 0;
    } catch {
      // If camera failed or was denied while requesting video, gracefully retry audio-only
      if (initialVideo) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: false,
          });
        } catch (audioErr: unknown) {
          const msg =
            audioErr instanceof Error
              ? audioErr.message
              : 'Microphone permission is required to join the call.';
          this.callbacks.onStatusChange('error', msg);
          return { isCameraOn: false, error: msg };
        }
      } else {
        const msg = 'Microphone access denied. Allow mic permission to join this call.';
        this.callbacks.onStatusChange('error', msg);
        return { isCameraOn: false, error: msg };
      }
    }

    if (this.destroyed) {
      stream.getTracks().forEach((t) => t.stop());
      return { isCameraOn: false };
    }

    this.localStream = stream;
    this.isCameraOn = cameraGranted;
    this.callbacks.onLocalStream(stream);
    this.attachAudioAnalyser(this.userId, stream);
    this.startSpeakingLoop();

    if (!supabase) {
      this.callbacks.onStatusChange('connected');
      return { isCameraOn: this.isCameraOn };
    }

    const topic = `room_calls:mesh:${this.callId}`;
    this.channel = supabase.channel(topic, {
      config: {
        presence: { key: this.userId },
        broadcast: { self: false },
      },
    });

    this.channel.on('presence', { event: 'sync' }, () => {
      if (this.destroyed || !this.channel) return;
      const state = this.channel.presenceState();
      const peerIds = Object.keys(state).filter((id) => id && id !== this.userId);

      // Tear down departed peers
      for (const existingId of Array.from(this.peers.keys())) {
        if (!peerIds.includes(existingId)) {
          this.closePeer(existingId);
        }
      }

      // Connect to newly present peers
      for (const peerId of peerIds) {
        if (!this.peers.has(peerId)) {
          const shouldOffer = this.userId > peerId;
          void this.ensurePeer(peerId, shouldOffer);
        }
      }
    });

    this.channel.on('broadcast', { event: 'signal' }, ({ payload }) => {
      if (this.destroyed) return;
      const sig = payload as MeshSignal;
      if (!sig || sig.to !== this.userId || !sig.from || sig.from === this.userId) return;
      void this.handleSignal(sig);
    });

    this.channel.subscribe(async (status) => {
      if (this.destroyed) return;
      if (status === 'SUBSCRIBED') {
        await this.channel?.track({ joined_at: Date.now() });
        this.callbacks.onStatusChange('connected');
      } else if (status === 'CHANNEL_ERROR') {
        this.callbacks.onStatusChange('error', 'Lost signaling connection. Reconnecting…');
      }
    });

    return { isCameraOn: this.isCameraOn };
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    this.localStream?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    if (muted) {
      this.setSpeaking(this.userId, false);
    }
  }

  public async setCameraEnabled(enabled: boolean): Promise<boolean> {
    if (!this.localStream) return false;

    if (!enabled) {
      this.localStream.getVideoTracks().forEach((track) => {
        track.stop();
        this.localStream?.removeTrack(track);
      });
      this.isCameraOn = false;
      this.callbacks.onLocalStream(new MediaStream(this.localStream.getTracks()));
      for (const [peerId, pc] of this.peers.entries()) {
        const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (videoSender) {
          try {
            await videoSender.replaceTrack(null);
          } catch {
            // Ignore sender errors during teardown
          }
        }
        void this.renegotiate(peerId, pc);
      }
      return false;
    }

    // Stop and release existing video tracks BEFORE calling getUserMedia.
    // Mobile Android/iOS devices refuse to open front and rear cameras simultaneously.
    const hadLiveVideo = this.localStream.getVideoTracks().length > 0;
    if (hadLiveVideo) {
      this.localStream.getVideoTracks().forEach((t) => {
        t.stop();
        this.localStream?.removeTrack(t);
      });
      await new Promise((r) => window.setTimeout(r, 110));
    }

    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: this.facingMode },
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      const newTrack = camStream.getVideoTracks()[0];
      if (!newTrack) {
        this.isCameraOn = false;
        this.callbacks.onLocalStream(new MediaStream(this.localStream.getTracks()));
        return false;
      }

      if (this.destroyed) {
        newTrack.stop();
        return false;
      }

      this.localStream.addTrack(newTrack);
      this.isCameraOn = true;
      this.callbacks.onFacingModeChange?.(this.facingMode);
      this.callbacks.onLocalStream(new MediaStream(this.localStream.getTracks()));

      for (const [peerId, pc] of this.peers.entries()) {
        const videoSender = pc
          .getSenders()
          .find((s) => s.track?.kind === 'video' || (!s.track && pc.getTransceivers().some((t) => t.sender === s && t.receiver.track?.kind === 'video')));
        if (videoSender) {
          await videoSender.replaceTrack(newTrack);
        } else {
          pc.addTrack(newTrack, this.localStream);
        }
        void this.renegotiate(peerId, pc);
      }
      return true;
    } catch {
      // Fallback: if switching failed, revert facingMode and try restoring camera
      if (hadLiveVideo) {
        this.isCameraOn = false;
        this.callbacks.onLocalStream(new MediaStream(this.localStream.getTracks()));
      }
      return this.isCameraOn;
    }
  }

  public async flipCamera(): Promise<'user' | 'environment'> {
    if (!this.isCameraOn) return this.facingMode;
    const prevMode = this.facingMode;
    const nextMode: 'user' | 'environment' = prevMode === 'user' ? 'environment' : 'user';
    this.facingMode = nextMode;
    const ok = await this.setCameraEnabled(true);
    if (!ok) {
      this.facingMode = prevMode;
      await this.setCameraEnabled(true);
    }
    this.callbacks.onFacingModeChange?.(this.facingMode);
    return this.facingMode;
  }

  private async ensurePeer(peerId: string, createOffer: boolean): Promise<RTCPeerConnection> {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    this.peers.set(peerId, pc);

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.ontrack = (event) => {
      if (this.destroyed) return;
      const stream =
        event.streams && event.streams[0]
          ? event.streams[0]
          : new MediaStream([event.track]);
      this.remoteStreams = { ...this.remoteStreams, [peerId]: stream };
      this.callbacks.onRemoteStreamsChange(this.remoteStreams);
      if (event.track.kind === 'audio') {
        this.attachAudioAnalyser(peerId, stream);
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && !this.destroyed) {
        this.sendSignal({
          from: this.userId,
          to: peerId,
          type: 'ice',
          candidate: event.candidate.toJSON(),
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        if (!this.destroyed && pc.connectionState === 'closed') {
          this.closePeer(peerId);
        }
      }
    };

    if (createOffer) {
      await this.renegotiate(peerId, pc);
    }

    return pc;
  }

  private async renegotiate(peerId: string, pc: RTCPeerConnection): Promise<void> {
    if (this.destroyed || pc.signalingState === 'closed') return;
    try {
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      await pc.setLocalDescription(offer);
      this.sendSignal({
        from: this.userId,
        to: peerId,
        type: 'offer',
        sdp: pc.localDescription || offer,
      });
    } catch {
      // Ignore transient renegotiation races
    }
  }

  private async handleSignal(sig: MeshSignal): Promise<void> {
    if (sig.type === 'offer' && sig.sdp) {
      const pc = await this.ensurePeer(sig.from, false);
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
        await this.flushPendingIce(sig.from, pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.sendSignal({
          from: this.userId,
          to: sig.from,
          type: 'answer',
          sdp: pc.localDescription || answer,
        });
      } catch {
        // Ignore stale offer race
      }
      return;
    }

    if (sig.type === 'answer' && sig.sdp) {
      const pc = this.peers.get(sig.from);
      if (!pc) return;
      try {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
          await this.flushPendingIce(sig.from, pc);
        }
      } catch {
        // Ignore stale answer
      }
      return;
    }

    if (sig.type === 'ice' && sig.candidate) {
      const pc = this.peers.get(sig.from);
      if (!pc || !pc.remoteDescription) {
        const list = this.pendingIce.get(sig.from) || [];
        list.push(sig.candidate);
        this.pendingIce.set(sig.from, list);
        return;
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(sig.candidate));
      } catch {
        // Ignore invalid/late ICE candidate
      }
    }
  }

  private async flushPendingIce(peerId: string, pc: RTCPeerConnection): Promise<void> {
    const queued = this.pendingIce.get(peerId);
    if (!queued || queued.length === 0) return;
    this.pendingIce.delete(peerId);
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // Ignore invalid candidate
      }
    }
  }

  private sendSignal(sig: MeshSignal): void {
    if (!this.channel || this.destroyed) return;
    void this.channel.send({
      type: 'broadcast',
      event: 'signal',
      payload: sig,
    });
  }

  private closePeer(peerId: string): void {
    const pc = this.peers.get(peerId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // Ignore close errors
      }
      this.peers.delete(peerId);
    }
    this.pendingIce.delete(peerId);
    this.analysers.delete(peerId);

    if (this.remoteStreams[peerId]) {
      const next = { ...this.remoteStreams };
      delete next[peerId];
      this.remoteStreams = next;
      this.callbacks.onRemoteStreamsChange(this.remoteStreams);
    }
    this.setSpeaking(peerId, false);
  }

  private attachAudioAnalyser(id: string, stream: MediaStream): void {
    if (stream.getAudioTracks().length === 0) return;
    try {
      if (!this.audioCtx) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        this.audioCtx = new Ctx();
      }
      const source = this.audioCtx.createMediaStreamSource(stream);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.analysers.set(id, { analyser, data });
    } catch {
      // Ignore AudioContext restriction errors
    }
  }

  private startSpeakingLoop(): void {
    if (this.speakTimer !== null) return;
    this.speakTimer = window.setInterval(() => {
      if (this.destroyed) return;
      for (const [id, entry] of this.analysers.entries()) {
        if (id === this.userId && this.isMuted) {
          this.setSpeaking(id, false);
          continue;
        }
        entry.analyser.getByteFrequencyData(entry.data);
        let sum = 0;
        for (let i = 0; i < entry.data.length; i++) sum += entry.data[i];
        const avg = sum / entry.data.length;
        this.setSpeaking(id, avg > 22);
      }
    }, 180);
  }

  private setSpeaking(id: string, isSpeaking: boolean): void {
    if (Boolean(this.speakingIds[id]) === isSpeaking) return;
    this.speakingIds = { ...this.speakingIds, [id]: isSpeaking };
    this.callbacks.onSpeakingChange(this.speakingIds);
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.speakTimer !== null) {
      window.clearInterval(this.speakTimer);
      this.speakTimer = null;
    }
    for (const peerId of Array.from(this.peers.keys())) {
      this.closePeer(peerId);
    }
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    this.callbacks.onLocalStream(null);
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    if (this.channel && supabase) {
      void this.channel.untrack().catch(() => {});
      void supabase.removeChannel(this.channel);
      this.channel = null;
    }
  }
}
