import { Capacitor } from '@capacitor/core';
import { UdpSocket } from 'capacitor-udp-socket';

/**
 * NetworkTopologyProvider manages local network interface detection,
 * local IP address derivation, and subnet mapping.
 */
export class NetworkTopologyProvider {
    private static cachedLocalIP: string | null = null;
    private static learnedSubnets: Set<string> = new Set();

    /**
     * Attempts to find the best local IPv4 address for the current device.
     */
    public static async getLocalIP(forceRefresh: boolean = false): Promise<string | null> {
        if (!forceRefresh && this.cachedLocalIP) return this.cachedLocalIP;

        let ip: string | null = null;

        // Try getting IP via Capacitor Plugin
        try {
            if ((UdpSocket as any).getInterfaces && Capacitor.getPlatform() !== 'web') {
                const { interfaces } = await (UdpSocket as any).getInterfaces();
                
                const priorityInterfaces = interfaces.filter((i: any) => 
                    i.family === 'IPv4' && 
                    i.address !== '127.0.0.1' && 
                    !i.address.startsWith('169.254') &&
                    (i.name?.toLowerCase().includes('wlan') || 
                     i.name?.toLowerCase().includes('ap') || 
                     i.name?.toLowerCase().includes('eth') ||
                     i.name?.toLowerCase().includes('br') ||
                     i.address === '192.168.43.1')
                );

                // Prioritize Android Hotspot Host IP
                const hotspotHost = priorityInterfaces.find((i: any) => i.address === '192.168.43.1');
                
                const bestMatch = hotspotHost || priorityInterfaces[0] || interfaces.find((i: any) => 
                    i.family === 'IPv4' && i.address !== '127.0.0.1' && !i.address.startsWith('169.254')
                );

                if (bestMatch) {
                    ip = bestMatch.address;
                }
            }
        } catch (e) {
            console.warn("NetworkTopologyProvider: Failed to get interfaces from plugin", e);
        }

        // Fallback to WebRTC detection if plugin fails
        if (!ip) {
            ip = await this.getLocalIPWeb();
        }

        if (ip) {
            this.cachedLocalIP = ip;
            // Automatically learn current subnet
            this.learnSubnetFromIP(ip);
        }

        return ip;
    }

    /**
     * WebRTC-based IP detection (works in most browsers).
     */
    private static async getLocalIPWeb(): Promise<string | null> {
        return new Promise((resolve) => {
            try {
                const pc = new RTCPeerConnection({ iceServers: [] });
                pc.createDataChannel("");
                pc.createOffer().then(offer => pc.setLocalDescription(offer));
                
                const timeout = setTimeout(() => {
                    pc.close();
                    resolve(null);
                }, 3000);

                pc.onicecandidate = (ice) => {
                    if (!ice || !ice.candidate || !ice.candidate.candidate) return;
                    
                    const ipRegex = /([0-9]{1,3}(\.[0-9]{1,3}){3}|[a-f0-9]{1,4}(:[a-f0-9]{1,4}){7})/;
                    const match = ipRegex.exec(ice.candidate.candidate);
                    
                    if (match && match[1]) {
                        const candidateIP = match[1];
                        if (!candidateIP.endsWith('.local') && candidateIP !== '0.0.0.0' && candidateIP !== '127.0.0.1') {
                            clearTimeout(timeout);
                            pc.onicecandidate = () => {};
                            pc.close();
                            resolve(candidateIP);
                        }
                    }
                };
            } catch (e) {
                console.error("NetworkTopologyProvider: WebRTC detection failed", e);
                resolve(null);
            }
        });
    }

    /**
     * Extracts and saves a subnet from a given IP address.
     */
    public static learnSubnetFromIP(remoteIP: string): void {
        if (!remoteIP || !remoteIP.includes('.')) return;
        const parts = remoteIP.split('.');
        if (parts.length === 4) {
            const subnet = `${parts[0]}.${parts[1]}.${parts[2]}.`;
            this.learnedSubnets.add(subnet);
        }
    }

    /**
     * Generates a list of target broadcast addresses for discovery.
     */
    public static async getBroadcastAddresses(): Promise<string[]> {
        const BROADCAST_IP = '255.255.255.255';
        const MULTICAST_IP = '239.255.255.250';
        
        const addresses = new Set<string>([BROADCAST_IP, MULTICAST_IP]);
        
        const localIP = await this.getLocalIP();
        if (localIP && localIP.includes('.')) {
            const parts = localIP.split('.');
            if (parts.length === 4) {
                const thirdOctet = parseInt(parts[2]);
                
                // Direct subnet broadcast
                addresses.add(`${parts[0]}.${parts[1]}.${parts[2]}.255`);
                
                // Adjacent subnets (often used on shared campus/office networks)
                if (thirdOctet > 0) addresses.add(`${parts[0]}.${parts[1]}.${thirdOctet - 1}.255`);
                if (thirdOctet < 255) addresses.add(`${parts[0]}.${parts[1]}.${thirdOctet + 1}.255`);
                
                // Broader directed broadcast for Class A/B subnets
                if (parts[0] === '10' || (parts[0] === '172' && parseInt(parts[1]) >= 16 && parseInt(parts[1]) <= 31)) {
                    addresses.add(`${parts[0]}.${parts[1]}.255.255`);
                }
            }
        }
        
        // Add common Hotspot/Router subnets
        const commonSubnets = [
            '192.168.43.', // Android Host
            '192.168.49.', // Android Wifi Direct
            '172.20.10.',  // iOS Hotspot
            '192.168.1.',
            '192.168.0.',
            '10.0.0.'
        ];

        for (const subnet of commonSubnets) {
            addresses.add(`${subnet}255`);
            if (subnet === '192.168.43.') addresses.add(`${subnet}1`); // Android AP Host Unicast
        }

        // Add dynamically learned subnets
        this.learnedSubnets.forEach(subnet => {
            addresses.add(`${subnet}255`);
        });

        return Array.from(addresses);
    }

    public static getCachedIP(): string | null {
        return this.cachedLocalIP;
    }

    public static clearCache(): void {
        this.cachedLocalIP = null;
        this.learnedSubnets.clear();
    }
}
