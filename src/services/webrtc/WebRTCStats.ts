export class WebRTCStats {
  private statsInterval: NodeJS.Timeout | null = null;
  private currentBitrate: number = 2500000;
  private minBitrate: number = 100000;
  private maxBitrate: number = 5000000;
  private lastPacketLoss: number = 0;

  startMonitoring(
    pc: RTCPeerConnection, 
    onQualityChange?: (quality: 'Good' | 'Poor') => void
  ) {
    this.stopMonitoring();
    
    this.statsInterval = setInterval(async () => {
        if (!pc || pc.connectionState !== 'connected') return;

        try {
            const stats = await pc.getStats();
            let rtt = 0;
            let cumulativePacketLoss = 0;
            let availableOutgoingBitrate = 0;

            stats.forEach(report => {
                if (report.type === 'candidate-pair' && report.state === 'succeeded') {
                    rtt = report.currentRoundTripTime * 1000;
                    if (report.availableOutgoingBitrate) {
                        availableOutgoingBitrate = report.availableOutgoingBitrate;
                    }
                }
                if (report.type === 'inbound-rtp' && report.kind === 'video') {
                    cumulativePacketLoss = report.packetsLost || 0;
                }
            });

            const packetLossDiff = Math.max(0, cumulativePacketLoss - this.lastPacketLoss);
            this.lastPacketLoss = cumulativePacketLoss;

            let quality: 'Good' | 'Poor' = 'Good';
            const rttLimit = 350;
            const lossLimit = 5;

            if (rtt > rttLimit || packetLossDiff > lossLimit) {
                quality = 'Poor';
                console.log(`WEBRTC_STATS: Poor quality detected (RTT: ${rtt.toFixed(0)}ms, Loss: ${packetLossDiff})`);
            }

            if (onQualityChange) onQualityChange(quality);

            if (quality === 'Poor') {
                this.currentBitrate = Math.max(this.minBitrate, this.currentBitrate * 0.5);
                this.applyBitrateLimit(pc, this.currentBitrate);
            } else if (quality === 'Good' && availableOutgoingBitrate > this.currentBitrate * 1.3) {
                this.currentBitrate = Math.min(this.maxBitrate, this.currentBitrate * 1.2);
                this.applyBitrateLimit(pc, this.currentBitrate);
            }
        } catch (e) {
            console.warn("WEBRTC_STATS: error", e);
        }
    }, 5000);
  }

  stopMonitoring() {
    if (this.statsInterval) {
        clearInterval(this.statsInterval);
        this.statsInterval = null;
    }
  }

  applyBitrateLimit(pc: RTCPeerConnection, bitrateBps: number) {
      const senders = pc.getSenders();
      const videoSender = senders.find(s => s.track && s.track.kind === 'video');
      
      if (videoSender) {
          const parameters = videoSender.getParameters();
          if (!parameters.encodings || parameters.encodings.length === 0) {
              parameters.encodings = [{}];
          }
          parameters.encodings[0].maxBitrate = bitrateBps;
          (parameters.encodings[0] as any).minBitrate = 100000;
          (parameters as any).degradationPreference = 'maintain-resolution';
          
          videoSender.setParameters(parameters).catch(e => {
              console.warn("WEBRTC_STATS: Failed to set bitrate parameters", e);
          });
      }
  }

  reset(): void {
    this.stopMonitoring();
    this.lastPacketLoss = 0;
    this.currentBitrate = 2500000;
  }
}
