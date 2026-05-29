import CryptoJS from 'crypto-js';

/**
 * Derives a strong key from a password using PBKDF2.
 * This implements the "Key Derivation" requirement.
 */
const deriveKey = (password: string): string => {
    const salt = CryptoJS.enc.Hex.parse('alaan_app_secure_salt_2026'); // Static salt for this app
    const key = CryptoJS.PBKDF2(password, salt, {
        keySize: 256 / 32,
        iterations: 1000
    });
    return key.toString();
};

export const encryptData = (data: any, password?: string | null): string => {
    const jsonStr = JSON.stringify(data);
    if (!password) return jsonStr;
    
    const key = deriveKey(password);
    return CryptoJS.AES.encrypt(jsonStr, key).toString();
};

export const decryptData = (ciphertext: string, password?: string | null): any => {
    if (!password) {
        try { return JSON.parse(ciphertext); } catch (e) { return null; }
    }
    
    try {
        const key = deriveKey(password);
        const bytes = CryptoJS.AES.decrypt(ciphertext, key);
        const decryptedData = bytes.toString(CryptoJS.enc.Utf8);
        
        if (!decryptedData) {
            // Fallback to raw parse if it wasn't encrypted (for backward compatibility during migration)
            try { return JSON.parse(ciphertext); } catch (e) { return null; }
        }
        return JSON.parse(decryptedData);
    } catch (e) {
        try {
            return JSON.parse(ciphertext);
        } catch (e2) {
            console.error("EncryptionUtil: Failed to decrypt or parse data", e);
            return null;
        }
    }
};
