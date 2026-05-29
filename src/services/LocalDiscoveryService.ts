import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

import { backgroundService } from './BackgroundService';
import { settingsService } from './SettingsService';
import { LocalPacketHandler } from './LocalPacketHandler';
import { NetworkTopologyProvider } from './NetworkTopologyProvider';
import { LocalTransport, TransportMessage } from './LocalTransport';
import { NativeUdp } from './NativeUdp';

export interface DiscoveredPeer {
    name: string;
    ip: string;
    deviceId?: string;
    discoveryCode?: string;
    lastSeen: number;
    hasPassword?: boolean;
    isOffline?: boolean;
    isBusy?: boolean;
    isVisible?: boolean;
}

export class LocalDiscoveryService {
    private static instance: LocalDiscoveryService;
    private transport: LocalTransport;
    
    private isScanning = false;
    private isBroadcasting = false;
    private isPaused = false;
    private broadcastInterval: any = null;
    private scanInterval: any = null;
    private subnetScanInterval: any = null;
    
    private peerName: string = '';
    private deviceId: string = '';
    private discoveryCode: string = '';
    private password?: string;
    private isBusy: boolean = false;
    private logBuffer: string[] = [];
    private isAppActive = true;
    private isBackgroundMode = false;
    private lastPeerFoundTime = 0;
    
    private onPeerFoundCallback: ((peer: DiscoveredPeer) => void) | null = null;
    private onSignalReceivedCallback: ((signal: any, ip: string, isAccepting?: boolean, isRejecting?: boolean, isAutoWakeup?: boolean) => void) | null = null;
    private nativeSignalListener: any = null;
    
    private readonly PORT = 55555;
    private readonly DISCOVERY_INTERVAL = 5000;
    private readonly PRESENCE_INTERVAL = 5000;
    private readonly BUSY_PRESENCE_INTERVAL = 15000; // Throttled when in call
    private readonly BACKGROUND_PRESENCE_INTERVAL = 20000; // Even slower in background

    private constructor() {
        this.transport = new LocalTransport(
            (msg) => this.handleTransportMessage(msg),
            (msg) => this.log(msg)
        );

        let savedId = settingsService.get('fallbackDeviceId');
        if (!savedId) {
            savedId = Math.random().toString(36).substring(2, 15);
            settingsService.set('fallbackDeviceId', savedId);
        }
        this.deviceId = savedId;
        this.discoveryCode = settingsService.get('offlineDiscoveryCode') || '';

        if (Capacitor.isNativePlatform()) {
            App.addListener('appStateChange', ({ isActive }) => {
                this.isAppActive = isActive;
                this.log(`App state changed: active=${isActive}`);
            });
        }
    }

    public static getInstance(): LocalDiscoveryService {
        if (!LocalDiscoveryService.instance) {
            LocalDiscoveryService.instance = new LocalDiscoveryService();
        }
        return LocalDiscoveryService.instance;
    }

    private onLogCallback: ((msg: string) => void) | null = null;

    public setOnLog(callback: (msg: string) => void) {
        this.onLogCallback = callback;
    }

    public log(msg: string) {
        const entry = `[${new Date().toLocaleTimeString()}] ${msg}`;
        this.logBuffer.push(entry);
        if (this.logBuffer.length > 500) this.logBuffer.shift();
        console.log(`UDP: ${msg}`);
        if (this.onLogCallback) this.onLogCallback(msg);
    }

    public getLogs(): string[] {
        return [...this.logBuffer];
    }

    public clearLogs() {
        this.logBuffer = [];
    }

    public async requestPermissions(): Promise<boolean> {
        if (Capacitor.getPlatform() === 'web') return true;
        
        try {
            this.log("Permissions requested (Nearby Devices and Location).");
            if (Capacitor.getPlatform() === 'android') {
                const result = await NativeUdp.requestPermissions();
                this.log(`Native permissions result: ${JSON.stringify(result)}`);
                return result.nearby === 'granted';
            }
            return true;
        } catch (e: any) {
            this.log(`Failed to request permissions: ${e.message || e}`);
            return false;
        }
    }

    public async initSocket(): Promise<boolean> {
        const initialized = await this.transport.initialize();
        if (!initialized) return false;

        // Background Signal Listener for Android Activity wake-up
        if (Capacitor.getPlatform() === 'android' && !this.nativeSignalListener) {
            this.nativeSignalListener = ((e: CustomEvent) => {
                try {
                    const data = LocalPacketHandler.parsePacket(e.detail.data);
                    const remoteIP = e.detail.ip;
                    if (!data || remoteIP === 'firebase') return;

                    const isAccepting = e.detail.isAccepting || false;
                    const isRejecting = e.detail.isRejecting || false;
                    const isAutoWakeup = e.detail.isAutoWakeup || false;

                    if (this.onSignalReceivedCallback) {
                        if (data.type === 'signal') {
                            this.onSignalReceivedCallback(data.payload, remoteIP, isAccepting, isRejecting, isAutoWakeup);
                        } else if (data.type === 'connection_request') {
                            this.onSignalReceivedCallback(data, remoteIP, isAccepting, isRejecting, isAutoWakeup);
                        }
                    }
                } catch(err) {
                    this.log(`Error parsing incoming native signal: ${err}`);
                }
            }) as EventListener;
            
            window.addEventListener('incoming_native_signal', this.nativeSignalListener);
        }

        return true;
    }

    private handleTransportMessage(msg: TransportMessage) {
        const { data, remoteIP } = msg;
        const myIP = NetworkTopologyProvider.getCachedIP();
        
        // Prevent feedback loop
        if (myIP && remoteIP === myIP) return;

        // Learn new subnet from peer IP
        NetworkTopologyProvider.learnSubnetFromIP(remoteIP);

        if (data.type === 'discovery_request') {
            if (this.isBroadcasting) {
                this.log(`Discovery request received from ${remoteIP}. Responding with presence.`);
                this.sendPresence(remoteIP); 
            }
        } else if (data.type === 'presence') {
            if (this.deviceId && data.deviceId === this.deviceId) return;

            if (this.isScanning && this.onPeerFoundCallback) {
                this.lastPeerFoundTime = Date.now();
                this.log(`Peer found: ${data.name} at ${remoteIP}`);
                this.onPeerFoundCallback({
                    name: data.name,
                    ip: remoteIP,
                    deviceId: data.deviceId,
                    discoveryCode: data.discoveryCode,
                    lastSeen: Date.now(),
                    hasPassword: !!data.hasPassword,
                    isOffline: !!data.isOffline,
                    isBusy: !!data.isBusy,
                    isVisible: data.isVisible !== undefined ? !!data.isVisible : true
                });
            }
        } else if (data.type === 'signal') {
            if (this.deviceId && data.deviceId === this.deviceId) return;

            // Password Validation for connection requests
            if (data.payload?.type === 'connection_request') {
                if (this.password && data.payload.password !== this.password) {
                    this.log(`Invalid password from ${remoteIP}. Rejecting.`);
                    this.sendSignal(remoteIP, { type: 'connection_reject', reason: 'invalid_password' });
                    return;
                }
            }

            if (this.onSignalReceivedCallback) {
                this.log(`Signal received from ${remoteIP}: ${data.payload?.type}`);
                if (this.isBackgroundMode && !this.isAppActive) {
                    backgroundService.updateNotification(`طلب اتصال جديد من ${remoteIP}`);
                }
                this.onSignalReceivedCallback(data.payload, remoteIP);
            }
        }
    }

    public async getLocalIP(): Promise<string | null> {
        return NetworkTopologyProvider.getLocalIP();
    }

    private async sendPresence(targetAddress?: string, isOffline: boolean = false) {
        if (!this.isBroadcasting && !isOffline) return;
        
        const presenceData = {
            type: 'presence',
            name: this.peerName,
            deviceId: this.deviceId,
            discoveryCode: this.discoveryCode || settingsService.get('offlineDiscoveryCode'),
            hasPassword: !!this.password,
            isOffline,
            isBusy: this.isBusy,
            isVisible: settingsService.get('offlineVisibility'),
            timestamp: Date.now()
        };

        if (targetAddress) {
            await this.transport.send(targetAddress, presenceData);
        } else {
            const addresses = await NetworkTopologyProvider.getBroadcastAddresses();
            this.log(`Broadcasting presence to ${addresses.length} targets`);
            for (const addr of addresses) {
                this.transport.send(addr, presenceData);
            }
        }
    }

    private async sendDiscoveryRequest() {
        if (!this.isScanning) return;
        
        const requestData = { type: 'discovery_request' };
        const addresses = await NetworkTopologyProvider.getBroadcastAddresses();
        this.log(`Sending discovery targets: ${addresses.length}`);
        
        for (const addr of addresses) {
            this.transport.send(addr, requestData);
        }
    }

    public setDeviceId(id: string) {
        this.deviceId = id;
        this.log(`Device ID set to: ${id}`);
    }

    public setBusy(busy: boolean) {
        if (this.isBusy !== busy) {
            this.isBusy = busy;
            this.log(`Presence busy state set to: ${busy}`);
            backgroundService.setBusy(busy);

            // Re-adjust broadcast interval if broadcasting
            if (this.isBroadcasting) {
                if (this.broadcastInterval) clearInterval(this.broadcastInterval);
                const interval = busy ? this.BUSY_PRESENCE_INTERVAL : 
                               (this.isBackgroundMode ? this.BACKGROUND_PRESENCE_INTERVAL : this.PRESENCE_INTERVAL);
                this.broadcastInterval = setInterval(() => this.sendPresence(), interval);
                
                // Burst presence to notify peers immediately of status change
                for (let i = 0; i < 2; i++) {
                    setTimeout(() => this.sendPresence(), i * 300);
                }
            }

            // Re-adjust scan interval if scanning
            if (this.isScanning) {
                if (this.scanInterval) clearInterval(this.scanInterval);
                // When busy, we scan MUCH slower (once every 30s) just to keep some awareness, 
                // but we mostly rely on incoming signals.
                const interval = busy ? 30000 : this.DISCOVERY_INTERVAL;
                this.scanInterval = setInterval(() => {
                    this.sendDiscoveryRequest();
                    if (Capacitor.getPlatform() === 'android' && Date.now() - this.lastPeerFoundTime > 15000) {
                        NativeUdp.refreshLocks().catch(() => {});
                    }
                }, interval);
                
                this.log(`Scan interval adjusted to ${interval}ms due to busy=${busy}`);
            }
        }
    }

    public async startBroadcasting(peerName: string, deviceId: string = '', password?: string, isBackground: boolean = false): Promise<void> {
        const initialized = await this.initSocket();
        if (!initialized) return;

        this.peerName = peerName;
        this.deviceId = deviceId || this.deviceId;
        this.password = password;
        this.isBroadcasting = true;
        this.isBackgroundMode = isBackground;

        this.sendPresence();
        
        if (this.broadcastInterval) clearInterval(this.broadcastInterval);
        const interval = isBackground ? this.BACKGROUND_PRESENCE_INTERVAL : this.PRESENCE_INTERVAL;
        this.broadcastInterval = setInterval(() => this.sendPresence(), interval);
        this.log(`Broadcasting enabled for ${peerName}`);
    }

    public getPassword(): string | undefined {
        return this.password;
    }

    public stopBroadcasting(isExplicitStop: boolean = true): void {
        if (this.isBroadcasting && isExplicitStop) {
            this.sendPresence(undefined, true);
        }
        this.isBroadcasting = false;
        // Do NOT set this.password = undefined here, to preserve it for UI and resume logic
        if (this.broadcastInterval) {
            clearInterval(this.broadcastInterval);
            this.broadcastInterval = null;
        }
    }

    public pauseDiscoveryAndBroadcasting() {
        this.log("Pausing LocalDiscoveryService");
        this.isPaused = true;
        if (this.broadcastInterval) { clearInterval(this.broadcastInterval); this.broadcastInterval = null; }
        if (this.scanInterval) { clearInterval(this.scanInterval); this.scanInterval = null; }
        if (this.subnetScanInterval) { clearInterval(this.subnetScanInterval); this.subnetScanInterval = null; }
    }

    public async resumeDiscoveryAndBroadcasting() {
        if (!this.isPaused) return;
        this.log("Resuming LocalDiscoveryService");
        this.isPaused = false;

        if (this.isBroadcasting && this.peerName) {
            await this.startBroadcasting(this.peerName, this.deviceId, this.password);
        }
        if (this.isScanning && this.onPeerFoundCallback) {
            const callback = this.onPeerFoundCallback;
            this.isScanning = false;
            await this.startDiscovery(callback);
        }
    }

    public async startDiscovery(onPeerFound: (peer: DiscoveredPeer) => void): Promise<void> {
        const initialized = await this.initSocket();
        if (!initialized) return;

        this.onPeerFoundCallback = onPeerFound;
        if (this.isScanning) return;
        this.isScanning = true;
        
        this.log("Scanning enabled.");
        this.sendDiscoveryRequest();
        
        if (this.scanInterval) clearInterval(this.scanInterval);
        this.scanInterval = setInterval(() => {
            this.sendDiscoveryRequest();
            if (Capacitor.getPlatform() === 'android' && Date.now() - this.lastPeerFoundTime > 15000) {
                NativeUdp.refreshLocks().catch(() => {});
            }
        }, this.DISCOVERY_INTERVAL);

        if (!this.subnetScanInterval) {
            this.scanSubnet(true).catch(() => {});
            this.subnetScanInterval = setInterval(() => {
                // Optimization: Skip heavy subnet scan if we are in a call or paused
                if (this.isScanning && !this.isPaused && !this.isBusy) {
                    this.scanSubnet(false).catch(() => {});
                }
            }, 60000); // Increased interval to 1 minute
        }
    }

    public stopDiscovery(): void {
        this.isScanning = false;
        this.onPeerFoundCallback = null;
        if (this.scanInterval) { clearInterval(this.scanInterval); this.scanInterval = null; }
        if (this.subnetScanInterval) { clearInterval(this.subnetScanInterval); this.subnetScanInterval = null; }
        this.log("Scanning disabled.");
    }

    public cleanup(): void {
        this.stopBroadcasting(true);
        this.stopDiscovery();
        this.transport.close();
        if (this.nativeSignalListener) {
            window.removeEventListener('incoming_native_signal', this.nativeSignalListener);
            this.nativeSignalListener = null;
        }
        if (Capacitor.getPlatform() === 'android') {
            NativeUdp.releaseWifiLocks().catch(() => {});
        }
    }

    public setOnSignalReceived(callback: (signal: any, ip: string, isAccepting?: boolean, isRejecting?: boolean, isAutoWakeup?: boolean) => void) {
        this.onSignalReceivedCallback = callback;
    }

    public async sendSignal(ip: string, payload: any): Promise<void> {
        const localIP = await NetworkTopologyProvider.getLocalIP();
        const initialized = await this.initSocket();
        if (!initialized) return;

        const signalData = { 
            type: 'signal', 
            deviceId: this.deviceId,
            payload: { ...payload, fromIP: localIP } 
        };
        
        this.log(`Sending signal ${payload.type} to ${ip}`);
        
        const send = () => this.transport.send(ip, signalData);
        send();

        // Retry logic for critical signals
        const criticalTypes = ['connection_accept', 'connection_request', 'webrtc_offer', 'webrtc_answer', 'ice_candidate', 'connection_reject', 'connection_ack', 'call_signal'];
        if (criticalTypes.includes(payload.type)) {
            [100, 300, 600, 1000].forEach(delay => setTimeout(send, delay));
            if (['connection_request', 'connection_accept', 'webrtc_offer', 'webrtc_answer', 'call_signal'].includes(payload.type)) {
                [1500, 2000, 3000, 5000].forEach(delay => setTimeout(send, delay));
            }
        }
    }
    
    public async ping(ip: string): Promise<void> {
        const initialized = await this.initSocket();
        if (!initialized) return;
        this.log(`Pinging ${ip}...`);
        await this.transport.send(ip, { type: 'discovery_request' });
    }

    public async scanSubnet(isInitial: boolean = false): Promise<void> {
        const localIP = await NetworkTopologyProvider.getLocalIP();
        const addresses = await NetworkTopologyProvider.getBroadcastAddresses();
        const subnetsToScan = new Set<string>();

        addresses.forEach(addr => {
            if (addr.endsWith('.255')) subnetsToScan.add(addr.replace('255', ''));
        });

        const chunkSize = isInitial ? 30 : 15;
        const delay = isInitial ? 50 : 150;

        for (const base of subnetsToScan) {
            if (this.isPaused) break;
            this.log(`Scanning subnet ${base}0/24...`);
            
            for (let i = 1; i <= 254; i += chunkSize) {
                if (this.isPaused || !this.isScanning) return;
                const promises = [];
                for (let j = i; j < i + chunkSize && j <= 254; j++) {
                    const target = base + j;
                    if (target === localIP) continue;
                    promises.push(this.ping(target));
                }
                await Promise.all(promises);
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }
    }
}
