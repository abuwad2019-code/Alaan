export class WebRTCData {
  public dataChannels: Map<string, RTCDataChannel> = new Map();

  setupDataChannel(
    channel: RTCDataChannel,
    callbacks: {
        onOpen?: (label: string) => void;
        onMessage?: (label: string, data: any) => void;
        onClose?: (label: string) => void;
    }
  ): void {
    const label = channel.label;
    this.dataChannels.set(label, channel);
    channel.binaryType = 'arraybuffer';

    const onOpenHandler = () => {
      console.log(`WEBRTC_DATA: Channel OPEN: ${label}`);
      if (callbacks.onOpen) callbacks.onOpen(label);
    };

    if (channel.readyState === 'open') {
      setTimeout(onOpenHandler, 0);
    } else {
      channel.onopen = onOpenHandler;
    }

    channel.onmessage = (event) => {
      if (callbacks.onMessage) callbacks.onMessage(label, event.data);
    };

    channel.bufferedAmountLowThreshold = 65536; // 64KB
    channel.onbufferedamountlow = () => {
        const resolve = (channel as any)._bufferResolve;
        if (resolve) {
            (channel as any)._bufferResolve = null;
            resolve();
        }
    };

    channel.onclose = () => {
      console.log(`WEBRTC_DATA: Channel CLOSED: ${label}`);
      this.dataChannels.delete(label);
      if (callbacks.onClose) callbacks.onClose(label);
    };

    channel.onerror = (error) => {
      console.error(`WEBRTC_DATA: Channel Error (${label})`, error);
    };
  }

  async sendMessage(message: string | ArrayBuffer, label: string): Promise<void> {
    const channel = this.dataChannels.get(label);
    if (channel && channel.readyState === 'open') {
      // If buffer is too high, wait before sending more
      if (channel.bufferedAmount > 1024 * 1024) { // 1MB limit
          await this.waitForBuffer(channel);
      }
      channel.send(message as any);
    } else {
      console.warn(`WEBRTC_DATA: Cannot send, channel ${label} not open`);
    }
  }

  private waitForBuffer(channel: RTCDataChannel): Promise<void> {
    return new Promise(resolve => {
        (channel as any)._bufferResolve = resolve;
    });
  }

  isChannelOpen(label: string): boolean {
    const channel = this.dataChannels.get(label);
    return !!channel && channel.readyState === 'open';
  }

  reset(): void {
    this.dataChannels.forEach(c => {
        c.onopen = null;
        c.onmessage = null;
        c.onclose = null;
        c.onerror = null;
        try { c.close(); } catch (e) {}
    });
    this.dataChannels.clear();
  }
}
