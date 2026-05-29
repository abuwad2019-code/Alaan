export class WebRTCMedia {
  private lastUpdatedStreamRef: MediaStream | null = null;
  public remoteStream: MediaStream | null = null;

  async updateStream(pc: RTCPeerConnection, stream: MediaStream): Promise<void> {
    console.log("WEBRTC_MEDIA: Updating local stream tracks");

    this.ensureTransceivers(pc);

    const transceivers = pc.getTransceivers();
    const tracks = stream.getTracks();
    
    if (this.lastUpdatedStreamRef === stream) return;
    this.lastUpdatedStreamRef = stream;

    for (const transceiver of transceivers) {
        if (transceiver.direction === 'stopped' || (transceiver as any).currentDirection === 'stopped') {
            continue;
        }

        const kind = transceiver.receiver.track.kind;
        const track = tracks.find(t => t.kind === kind);
        
        if (track) {
            try {
                if (transceiver.sender.track?.id !== track.id) {
                    await transceiver.sender.replaceTrack(track);
                }
                
                if ((transceiver.sender as any).setStreams) {
                    try { (transceiver.sender as any).setStreams(stream); } catch (e) {}
                }

                if ((transceiver as any).direction !== 'stopped' && transceiver.direction !== 'sendrecv') {
                    transceiver.direction = 'sendrecv';
                }
            } catch (e) {
                console.error(`WEBRTC_MEDIA: Error replacing ${kind} track:`, e);
            }
        } else {
            try {
                await transceiver.sender.replaceTrack(null);
                if (transceiver.direction === 'sendrecv') {
                    transceiver.direction = 'recvonly';
                }
            } catch (e) {
                console.error(`WEBRTC_MEDIA: Error removing ${kind} track:`, e);
            }
        }
    }
  }

  ensureTransceivers(pc: RTCPeerConnection): void {
    const transceivers = pc.getTransceivers();
    const kinds = ['audio', 'video'];
    
    kinds.forEach(kind => {
        const transceiver = transceivers.find(t => 
            ((t.receiver.track && t.receiver.track.kind === kind) || 
            (t.sender.track && t.sender.track.kind === kind)) &&
            (t as any).direction !== 'stopped' &&
            (t as any).currentDirection !== 'stopped'
        );
        
        if (!transceiver) {
            pc.addTransceiver(kind, { direction: 'sendrecv' });
        } else if (transceiver.direction !== 'sendrecv') {
            transceiver.direction = 'sendrecv';
        }
    });
  }

  stopStreaming(pc: RTCPeerConnection | null): void {
    if (pc) {
        pc.getTransceivers().forEach(transceiver => {
            try {
                if (transceiver.sender) transceiver.sender.replaceTrack(null).catch(() => {});
                if (typeof transceiver.stop === 'function') {
                    try { transceiver.stop(); } catch (e) {}
                } else if (transceiver.direction !== 'inactive' && transceiver.direction !== 'stopped') {
                    transceiver.direction = 'inactive';
                }
            } catch (e) {}
        });
    }

    if (this.remoteStream) {
        this.remoteStream.getTracks().forEach(track => {
            try { track.stop(); } catch (e) {}
        });
        this.remoteStream = null;
    }
    this.lastUpdatedStreamRef = null;
  }

  handleRemoteTrack(event: RTCTrackEvent): MediaStream {
    const track = event.track;
    const stream = event.streams[0];
    
    if (stream) {
      this.remoteStream = stream;
    } else {
      if (!this.remoteStream) {
        this.remoteStream = new MediaStream();
      }
      const existingTrack = this.remoteStream.getTracks().find(t => t.id === track.id);
      if (!existingTrack) {
        this.remoteStream.addTrack(track);
      }
    }
    
    // Force a new MediaStream object to trigger React state updates
    const updatedStream = new MediaStream(this.remoteStream.getTracks());
    this.remoteStream = updatedStream;
    return this.remoteStream;
  }
}
