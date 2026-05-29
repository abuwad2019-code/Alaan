import { Capacitor } from '@capacitor/core';
import { UdpSocket } from 'capacitor-udp-socket';
import { NativeUdp } from './NativeUdp';
import { LocalPacketHandler } from './LocalPacketHandler';

export interface TransportMessage {
    data: any;
    remoteIP: string;
}

/**
 * LocalTransport handles the low-level UDP and Web communication.
 * It abstracts away the differences between Native Android UDP, 
 * standard Capacitor UDP sockets, and Browser BroadcastChannel.
 */
export class LocalTransport {
    private socketId: number | null = null;
    private receiveListener: any = null;
    private nativeListener: any = null;
    private webChannel: BroadcastChannel | null = null;
    private readonly PORT = 55555;
    
    private onMessageCallback: (msg: TransportMessage) => void;
    private logCallback: (msg: string) => void;

    constructor(onMessage: (msg: TransportMessage) => void, log: (msg: string) => void) {
        this.onMessageCallback = onMessage;
        this.logCallback = log;
    }

    public async initialize(): Promise<boolean> {
        const platform = Capacitor.getPlatform();

        if (platform === 'web') {
            return this.initWeb();
        }

        if (platform === 'android') {
            return this.initNativeAndroid();
        }

        return this.initStandardUdp();
    }

    private initWeb(): boolean {
        if (!this.webChannel) {
            this.webChannel = new BroadcastChannel('alaan_local_discovery');
            this.webChannel.onmessage = (event) => {
                this.onMessageCallback({
                    data: event.data,
                    remoteIP: event.data.fromIP || '127.0.0.1'
                });
            };
        }
        return true;
    }

    private lastProcessedPackets = new Map<string, number>();
    private readonly PACKET_CACHE_TIME = 2000; // 2 seconds

    private onReceive(data: string, remoteIP: string) {
        // Simple hash to avoid processing identical packets from same IP within narrow window
        const hash = `${remoteIP}_${data.substring(0, 50)}_${data.length}`;
        const now = Date.now();
        if (this.lastProcessedPackets.has(hash)) {
            if (now - (this.lastProcessedPackets.get(hash) || 0) < this.PACKET_CACHE_TIME) return;
        }
        this.lastProcessedPackets.set(hash, now);
        
        // Cleanup cache occasionally
        if (this.lastProcessedPackets.size > 50) {
            for (const [h, t] of this.lastProcessedPackets.entries()) {
                if (now - t > this.PACKET_CACHE_TIME) this.lastProcessedPackets.delete(h);
            }
        }

        const packet = LocalPacketHandler.parsePacket(data);
        if (packet) {
            this.onMessageCallback({
                data: packet,
                remoteIP
            });
        }
    }

    private async initNativeAndroid(): Promise<boolean> {
        if (this.nativeListener) return true;

        try {
            this.nativeListener = await NativeUdp.addListener('onMessage', (res: any) => {
                if (res.data) this.onReceive(res.data, res.ip);
            });
            this.socketId = 999; // Dummy focus
            return true;
        } catch (e) {
            this.logCallback(`LocalTransport: Native Android UDP failed: ${e}`);
            return false;
        }
    }

    private async initStandardUdp(): Promise<boolean> {
        if (this.socketId !== null && this.socketId !== 999) return true;

        try {
            const { socketId } = await UdpSocket.create({ properties: { name: 'alaan_discovery' } });
            await UdpSocket.bind({ socketId, port: this.PORT, address: '0.0.0.0' });
            await UdpSocket.setBroadcast({ socketId, enabled: true });
            
            this.socketId = socketId;

            if (this.receiveListener) this.receiveListener.remove();
            
            this.receiveListener = await UdpSocket.addListener('receive', (event) => {
                if (event.socketId !== this.socketId) return;
                if (event.buffer && event.remoteAddress) {
                    this.onReceive(event.buffer, event.remoteAddress);
                }
            });

            return true;
        } catch (e) {
            this.logCallback(`LocalTransport: Standard UDP bind failed: ${e}`);
            return false;
        }
    }

    public async send(address: string, data: any): Promise<void> {
        const platform = Capacitor.getPlatform();
        
        if (platform === 'web') {
            this.webChannel?.postMessage({ ...data, fromIP: '127.0.0.1' });
            return;
        }

        const buffer = LocalPacketHandler.formatPacket(data);

        try {
            if (platform === 'android') {
                await NativeUdp.sendPacket({ ip: address, message: buffer });
            } else if (this.socketId !== null) {
                await UdpSocket.send({
                    socketId: this.socketId,
                    address: address,
                    port: this.PORT,
                    buffer
                });
            }
        } catch (e) {
            // Unicast/Broadcast might fail on some addresses if network is down
        }
    }

    public async getLocalIP(): Promise<string | null> {
        // This will be handled by NetworkTopologyProvider but transport can expose it if needed
        return null;
    }

    public close() {
        if (this.receiveListener) this.receiveListener.remove();
        if (this.nativeListener) this.nativeListener.remove();
        if (this.webChannel) this.webChannel.close();
        this.socketId = null;
        this.receiveListener = null;
        this.nativeListener = null;
        this.webChannel = null;
    }
}
