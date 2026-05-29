export class WebRTCSignaling {
  public remoteDescriptionSet: boolean = false;
  public candidateQueue: RTCIceCandidateInit[] = [];

  async setRemoteDescription(
    pc: RTCPeerConnection, 
    description: RTCSessionDescriptionInit
  ): Promise<void> {
    const currentState = pc.signalingState;
    console.log("WEBRTC_SIGNaling: Setting Remote Description", { 
        type: description.type, 
        state: currentState 
    });
    
    // Safety check: Prevent setting an answer if we are already stable
    if (description.type === 'answer' && currentState === 'stable') {
        console.warn("WEBRTC_SIGNaling: Ignoring answer SDP in stable state (already connected)");
        return;
    }

    // Safety check: Prevent setting an offer if we already have one
    if (description.type === 'offer' && currentState === 'have-remote-offer') {
        console.warn("WEBRTC_SIGNaling: Ignoring duplicate offer in have-remote-offer state");
        return;
    }

    try {
        await pc.setRemoteDescription(new RTCSessionDescription(description));
        this.remoteDescriptionSet = true;
        console.log("WEBRTC_SIGNaling: Remote Description set successfully");
    } catch (e) {
        // If it still happens to be stable by the time it executes or some other race, log but don't crash if it's a "stable" state error for an answer
        const err = e as Error;
        if (description.type === 'answer' && (pc.signalingState === 'stable' || err.message.includes('stable'))) {
            console.warn("WEBRTC_SIGNaling: Suppressing benign stable-state error for answer");
            this.remoteDescriptionSet = true; // Still mark as set because it implies we ARE connected
            return;
        }
        
        console.error("WEBRTC_SIGNaling: Failed to set remote description", e);
        throw e;
    }
  }

  async addIceCandidate(
    pc: RTCPeerConnection, 
    candidate: RTCIceCandidateInit
  ): Promise<void> {
    // Validate candidate object
    if (!candidate || (!candidate.candidate && candidate.sdpMid === null && candidate.sdpMLineIndex === null)) {
        console.warn("WEBRTC_SIGNaling: Received empty or invalid candidate, ignoring");
        return;
    }
    
    if (!this.remoteDescriptionSet) {
        console.log("WEBRTC_SIGNaling: Queueing candidate (remote description not set)");
        this.candidateQueue.push(candidate);
        return;
    }

    try {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (e) {
      console.error("WEBRTC_SIGNaling: Error adding ICE candidate", e);
    }
  }

  async processQueuedCandidates(pc: RTCPeerConnection): Promise<void> {
    if (this.candidateQueue.length > 0) {
        console.log(`WEBRTC_SIGNaling: Processing ${this.candidateQueue.length} queued candidates`);
        const candidates = [...this.candidateQueue];
        this.candidateQueue = [];
        
        for (const candidate of candidates) {
            await this.addIceCandidate(pc, candidate);
        }
    }
  }

  reset(): void {
    this.remoteDescriptionSet = false;
    this.candidateQueue = [];
  }
}
