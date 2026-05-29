import LZString from 'lz-string';
import { encryptSessionData, decryptSessionData } from './crypto';

// Compresses and encrypts the SDP JSON string to be small enough for a QR code and secure
export const compressSignal = (signal: any): string => {
  const jsonString = JSON.stringify(signal);
  const compressed = LZString.compressToEncodedURIComponent(jsonString);
  return encryptSessionData(compressed);
};

// Decrypts and decompresses the data back to JSON object
export const decompressSignal = (compressed: string): any => {
  try {
    // Try to decrypt first
    const decrypted = decryptSessionData(compressed);
    const payload = decrypted || compressed; // Fallback to raw if decryption fails

    const jsonString = LZString.decompressFromEncodedURIComponent(payload);
    if (!jsonString) return null;
    return JSON.parse(jsonString);
  } catch (e) {
    console.error("Decompression failed", e);
    return null;
  }
};

export const getSignalIP = (signal: any): string | null => {
    if (!signal) return null;
    if (typeof signal === 'string') {
        const decompressed = decompressSignal(signal);
        return decompressed?.ip || null;
    }
    return signal.ip || null;
};
