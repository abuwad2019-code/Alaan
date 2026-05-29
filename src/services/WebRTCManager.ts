import { ICE_SERVERS } from '../constants';
import { WebRTCSignaling } from './webrtc/WebRTCSignaling';
import { WebRTCMedia } from './webrtc/WebRTCMedia';
import { WebRTCData } from './webrtc/WebRTCData';
import { WebRTCStats } from './webrtc/WebRTCStats';

export class WebRTCManager {
  private peerConnection: RTCPeerConnection | null = null;
  private isClosed: boolean = false;

  // Sub-services
  private signaling = new WebRTCSignaling();
  private media = new WebRTCMedia();
  private data = new WebRTCData();
  private stats = new WebRTCStats();

  // Event Callbacks
  private _onIceCandidate: ((candidate: RTCIceCandidate) => void) | null = null;
  private localCandidateBuffer: RTCIceCandidate[] = [];

  public set onIceCandidate(callback: ((candidate: RTCIceCandidate) => void) | null) {
    this._onIceCandidate = callback;
    if (callback && this.localCandidateBuffer.length > 0) {
      console.log(`WEBRTC: Flushing ${this.localCandidateBuffer.length} buffered local candidates`);
      this.localCandidateBuffer.forEach(c => callback(c));
      this.localCandidateBuffer = [];
    }
  }

  public get onIceCandidate(): ((candidate: RTCIceCandidate) => void) | null {
    return this._onIceCandidate;
  }

  public get remoteStream(): MediaStream | null { return this.media.remoteStream; }

  public onTrack: ((stream: MediaStream) => void) | null = null;
  public onDataChannel: ((channel: RTCDataChannel) => void) | null = null;
  public onConnectionStateChange: ((state: RTCPeerConnectionState) => void) | null = null;
  public onIceConnectionStateChange: ((state: RTCIceConnectionState) => void) | null = null;
  public onDataChannelOpen: ((label: string) => void) | null = null;
  public onDataChannelClose: ((label: string) => void) | null = null;
  public onMessage: ((label: string, message: string | ArrayBuffer) => void) | null = null;
  public onConnectionQualityChange: ((quality: 'Good' | 'Poor') => void) | null = null;

  constructor() {}

  init(role: 'host' | 'guest'): void {
    this.isClosed = false;
    if (this.peerConnection) this.close();

    console.log(`WEBRTC: Initializing as ${role}`);
    try {
      this.peerConnection = new RTCPeerConnection({
        iceServers: ICE_SERVERS.iceServers,
        iceCandidatePoolSize: 1,
        iceTransportPolicy: 'all',
        bundlePolicy: 'max-bundle',
        rtcpMuxPolicy: 'require'
      });
    } catch (e) {
      console.error("WEBRTC: Init error", e);
      throw new Error("فشل تهيئة محرك الجلسة.");
    }

    this.signaling.reset();
    this.localCandidateBuffer = [];
    this.data.reset();

    this.setupListeners();
    this.stats.startMonitoring(this.peerConnection, (q) => {
        if (this.onConnectionQualityChange) this.onConnectionQualityChange(q);
    });

    if (role === 'host') {
      this.createChannel("system");
      this.createChannel("chat");
      this.createChannel("files");
    }
  }

  public getPeerConnection(): RTCPeerConnection | null {
    return this.peerConnection;
  }

  private createChannel(label: string, options?: RTCDataChannelInit): void {
    if (!this.peerConnection) return;
    const channel = this.peerConnection.createDataChannel(label, options);
    this.data.setupDataChannel(channel, this.getDataCallbacks());
  }

  private getDataCallbacks() {
    return {
        onOpen: (l: string) => this.onDataChannelOpen?.(l),
        onMessage: (l: string, d: any) => this.onMessage?.(l, d),
        onClose: (l: string) => this.onDataChannelClose?.(l)
    };
  }

  private setupListeners(): void {
    if (!this.peerConnection) return;

    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        if (this._onIceCandidate) this._onIceCandidate(event.candidate);
        else this.localCandidateBuffer.push(event.candidate);
      }
    };

    this.peerConnection.ontrack = (event) => {
      const stream = this.media.handleRemoteTrack(event);
      if (this.onTrack) this.onTrack(stream);
    };

    this.peerConnection.ondatachannel = (event) => {
      this.data.setupDataChannel(event.channel, this.getDataCallbacks());
      if (this.onDataChannel) this.onDataChannel(event.channel);
    };

    this.peerConnection.onconnectionstatechange = () => {
      if (this.peerConnection && this.onConnectionStateChange) {
        this.onConnectionStateChange(this.peerConnection.connectionState);
      }
    };

    this.peerConnection.oniceconnectionstatechange = () => {
      if (this.peerConnection && this.onIceConnectionStateChange) {
        this.onIceConnectionStateChange(this.peerConnection.iceConnectionState);
      }
    };
  }

  addTrack(track: MediaStreamTrack, stream: MediaStream): void {
    if (this.peerConnection) this.peerConnection.addTrack(track, stream);
  }

  async updateStream(stream: MediaStream): Promise<void> {
    if (this.peerConnection) await this.media.updateStream(this.peerConnection, stream);
  }

  stopStreaming(): void {
    this.media.stopStreaming(this.peerConnection);
    if (this.onTrack) (this.onTrack as any)(null);
  }

  async createOffer(options?: RTCOfferOptions): Promise<RTCSessionDescriptionInit> {
    if (this.isClosed || !this.peerConnection) throw new Error("PC not ready");
    const offer = await this.peerConnection.createOffer(options);
    await this.peerConnection.setLocalDescription(offer);
    return offer;
  }

  async createAnswer(): Promise<RTCSessionDescriptionInit> {
    if (this.isClosed || !this.peerConnection) throw new Error("PC not ready");
    const answer = await this.peerConnection.createAnswer();
    await this.peerConnection.setLocalDescription(answer);
    return answer;
  }

  async setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void> {
    if (this.isClosed || !this.peerConnection) throw new Error("PC not ready");
    await this.signaling.setRemoteDescription(this.peerConnection, description);
    await this.signaling.processQueuedCandidates(this.peerConnection);
  }

  async addIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (this.isClosed || !this.peerConnection) return;
    await this.signaling.addIceCandidate(this.peerConnection, candidate);
  }

  async restartIce(): Promise<RTCSessionDescriptionInit | null> {
    if (this.isClosed || !this.peerConnection) return null;
    try {
      const offer = await this.peerConnection.createOffer({ iceRestart: true });
      await this.peerConnection.setLocalDescription(offer);
      this.signaling.candidateQueue = [];
      return offer;
    } catch (e) {
      console.error("WEBRTC: ICE Restart fail", e);
      return null;
    }
  }

  async sendMessage(message: string | ArrayBuffer, label: string = "chat"): Promise<void> {
    await this.data.sendMessage(message, label);
  }

  isChannelOpen(label: string): boolean {
    return this.data.isChannelOpen(label);
  }

  areAllChannelsOpen(): boolean {
    return ["system", "chat", "files"].every(l => this.isChannelOpen(l));
  }

  getBufferedAmount(label: string = "chat"): number {
    const ch = this.data.dataChannels.get(label);
    return ch?.readyState === 'open' ? ch.bufferedAmount : -1;
  }

  close(): void {
    if (this.isClosed) return;
    this.isClosed = true;

    this.stats.reset();
    this.media.stopStreaming(this.peerConnection);
    this.data.reset();

    if (this.peerConnection) {
      try { this.peerConnection.close(); } catch (e) {}
      this.peerConnection = null;
    }

    this._onIceCandidate = null;
    this.onTrack = null;
    this.onDataChannel = null;
    this.onConnectionStateChange = null;
    this.onIceConnectionStateChange = null;
    this.onDataChannelOpen = null;
    this.onDataChannelClose = null;
    this.onMessage = null;
    this.onConnectionQualityChange = null;
  }
}
