import { useState, useCallback, useEffect } from 'react';
import { LocalDiscoveryService, DiscoveredPeer } from '../services/LocalDiscoveryService';

export const useUdpSignaling = () => {
    const [localIP, setLocalIP] = useState<string | null>(null);
    const [discoveredPeers, setDiscoveredPeers] = useState<DiscoveredPeer[]>([]);
    const [isBroadcasting, setIsBroadcasting] = useState(false);
    const [isDiscovering, setIsDiscovering] = useState(false);
    const [isScanningSubnet, setIsScanningSubnet] = useState(false);

    const discoveryService = LocalDiscoveryService.getInstance();

    useEffect(() => {
        discoveryService.initSocket().then(success => {
            if (success) {
                console.log("OFFLINE: UDP Socket initialized and listening.");
            } else {
                console.log("OFFLINE: Failed to initialize UDP Socket.");
            }
        });

        discoveryService.getLocalIP().then(ip => {
            if (ip) {
                console.log("OFFLINE: Local IP found:", ip);
                setLocalIP(ip);
            }
        });

        return () => {
            discoveryService.cleanup();
        };
    }, [discoveryService]);

    const startBroadcasting = useCallback(async (name: string, deviceId: string = '', password?: string, isBackground: boolean = false) => {
        await discoveryService.startBroadcasting(name, deviceId, password, isBackground);
        setIsBroadcasting(true);
    }, [discoveryService]);

    const stopBroadcasting = useCallback(() => {
        discoveryService.stopBroadcasting();
        setIsBroadcasting(false);
    }, [discoveryService]);

    const startDiscovery = useCallback(async () => {
        setDiscoveredPeers([]);
        await discoveryService.startDiscovery((peer) => {
            setDiscoveredPeers(prev => {
                if (peer.isOffline) {
                    return prev.filter(p => !((peer.deviceId && p.deviceId === peer.deviceId) || p.ip === peer.ip));
                }
                const exists = prev.find(p => (peer.deviceId && p.deviceId === peer.deviceId) || p.ip === peer.ip);
                if (exists) {
                    return prev.map(p => ((peer.deviceId && p.deviceId === peer.deviceId) || p.ip === peer.ip) ? peer : p);
                }
                return [...prev, peer];
            });
        });
        setIsDiscovering(true);
    }, [discoveryService]);

    const stopDiscovery = useCallback(() => {
        discoveryService.stopDiscovery();
        setIsDiscovering(false);
    }, [discoveryService]);

    const scanSubnet = useCallback(async () => {
        if (isScanningSubnet) return;
        setIsScanningSubnet(true);
        try {
            await discoveryService.scanSubnet();
        } finally {
            setIsScanningSubnet(false);
        }
    }, [discoveryService, isScanningSubnet]);

    return {
        localIP,
        discoveredPeers,
        isBroadcasting,
        isDiscovering,
        isScanningSubnet,
        startBroadcasting,
        stopBroadcasting,
        startDiscovery,
        stopDiscovery,
        scanSubnet,
        discoveryService
    };
};
