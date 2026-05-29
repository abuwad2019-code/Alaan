/**
 * KeyExchangeService.ts
 * Implements Perfect Forward Secrecy using ECDH (Elliptic Curve Diffie-Hellman)
 */

export class KeyExchangeService {
  private static instance: KeyExchangeService;
  private keyPair: CryptoKeyPair | null = null;
  private sharedSecret: CryptoKey | null = null;

  public static getInstance(): KeyExchangeService {
    if (!KeyExchangeService.instance) {
      KeyExchangeService.instance = new KeyExchangeService();
    }
    return KeyExchangeService.instance;
  }

  /**
   * Generates a new ephemeral ECDH key pair for a session
   */
  async generateKeyPair(): Promise<string> {
    this.keyPair = await window.crypto.subtle.generateKey(
      {
        name: "ECDH",
        namedCurve: "P-256",
      },
      false, // not extractable (private key)
      ["deriveKey"]
    );

    // Export public key to base64 to share it
    const exported = await window.crypto.subtle.exportKey(
      "spki",
      this.keyPair.publicKey
    );
    return btoa(String.fromCharCode(...new Uint8Array(exported)));
  }

  /**
   * Derives a shared symmetric key (AES-GCM) using the local private key and remote public key
   */
  async deriveSharedKey(remotePublicKeyB64: string): Promise<void> {
    if (!this.keyPair) {
        console.warn("KeyExchange: deriveSharedKey called without keyPair. Attempting to auto-generate...");
        await this.generateKeyPair();
    }
    
    if (!this.keyPair) throw new Error("Local key pair not generated");

    const remotePublicKeyBuffer = new Uint8Array(
      atob(remotePublicKeyB64).split("").map((c) => c.charCodeAt(0))
    );

    const remotePublicKey = await window.crypto.subtle.importKey(
      "spki",
      remotePublicKeyBuffer,
      {
        name: "ECDH",
        namedCurve: "P-256",
      },
      true,
      []
    );

    this.sharedSecret = await window.crypto.subtle.deriveKey(
      {
        name: "ECDH",
        public: remotePublicKey,
      },
      this.keyPair.privateKey,
      {
        name: "AES-GCM",
        length: 256,
      },
      true,
      ["encrypt", "decrypt"]
    );
  }

  /**
   * Encrypts data using the shared secret
   */
  async encrypt(data: string): Promise<string> {
    if (!this.sharedSecret) return data; // Fallback to plain if not established

    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(data);

    const encrypted = await window.crypto.subtle.encrypt(
      {
        name: "AES-GCM",
        iv: iv,
      },
      this.sharedSecret,
      encoded
    );

    // Combine IV + Encrypted data
    const combined = new Uint8Array(iv.length + encrypted.byteLength);
    combined.set(iv);
    combined.set(new Uint8Array(encrypted), iv.length);

    return btoa(String.fromCharCode(...combined));
  }

  /**
   * Decrypts data using the shared secret
   */
  async decrypt(ciphertextB64: string): Promise<string> {
    if (!this.sharedSecret) return ciphertextB64;

    try {
      const combined = new Uint8Array(
        atob(ciphertextB64).split("").map((c) => c.charCodeAt(0))
      );

      const iv = combined.slice(0, 12);
      const encrypted = combined.slice(12);

      const decrypted = await window.crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: iv,
        },
        this.sharedSecret,
        encrypted
      );

      return new TextDecoder().decode(decrypted);
    } catch (e) {
      console.error("Decryption failed:", e);
      return "[خطأ في فك التشفير - قد تكون المفاتيح غير متطابقة]";
    }
  }

  reset() {
    this.keyPair = null;
    this.sharedSecret = null;
  }
}

export const keyExchangeService = KeyExchangeService.getInstance();
