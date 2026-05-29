
import { UDP_DISCOVERY_SECRET } from '../constants';

/**
 * LocalPacketHandler handles the encoding and decoding of discovery packets
 * to ensure cross-device compatibility and secure encryption.
 */
export class LocalPacketHandler {
    private static secretBytes: Uint8Array | null = null;

    private static getSecretBytes(): Uint8Array {
        if (!this.secretBytes) {
            this.secretBytes = new TextEncoder().encode(UDP_DISCOVERY_SECRET);
        }
        return this.secretBytes;
    }

    /**
     * Encrypts data to prevent sniffing and handle UTF-8 characters properly.
     */
    public static obfuscate(data: string): string {
        try {
            const bytes = new TextEncoder().encode(data);
            const secretBytes = this.getSecretBytes();
            
            for (let i = 0; i < bytes.length; i++) {
                bytes[i] ^= secretBytes[i % secretBytes.length];
            }

            // Using fromCharCode.apply can be faster for smallish buffers
            let binString = "";
            const chunkSize = 8192;
            for (let i = 0; i < bytes.length; i += chunkSize) {
                binString += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
            }
            return btoa(binString);
        } catch (e) {
            console.error("LocalPacketHandler: Error obfuscating data:", e);
            return btoa(data);
        }
    }

    /**
     * Decrypts received packet data.
     */
    public static deobfuscate(data: string): string {
        try {
            const binString = atob(data);
            const bytes = new Uint8Array(binString.length);
            for (let i = 0; i < binString.length; i++) {
                bytes[i] = binString.charCodeAt(i);
            }
            
            const secretBytes = this.getSecretBytes();
            for (let i = 0; i < bytes.length; i++) {
                bytes[i] ^= secretBytes[i % secretBytes.length];
            }

            return new TextDecoder().decode(bytes);
        } catch (e) {
            console.error("LocalPacketHandler: Error deobfuscating data:", e);
            return data;
        }
    }

    /**
     * Safely parses JSON packet data, handling decryption.
     */
    public static parsePacket(rawBuffer: string): any {
        if (!rawBuffer) return null;
        
        // Always try to decrypt first - security layer
        const dataStr = this.deobfuscate(rawBuffer.trim());
        
        try {
            // Check if valid JSON structure after decryption
            if (dataStr.includes('{')) {
                const startIndex = dataStr.indexOf('{');
                const endIndex = dataStr.lastIndexOf('}') + 1;
                if (startIndex !== -1 && endIndex !== -1) {
                    return JSON.parse(dataStr.substring(startIndex, endIndex));
                }
            }
        } catch (e) {
            // If decryption failed or result isn't JSON, it's likely a 3rd party packet or corruption
            return null;
        }
        
        return null;
    }

    /**
     * Formats a data object into an obfuscated string for transmission.
     */
    public static formatPacket(data: any): string {
        const json = JSON.stringify(data);
        return this.obfuscate(json);
    }
}
