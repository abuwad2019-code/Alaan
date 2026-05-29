import localforage from 'localforage';

export class DeviceIdentityService {
  private static instance: DeviceIdentityService;
  private store: LocalForage;
  private cachedPublicKeyB64: string | null = null;
  private cachedPrivateKey: CryptoKey | null = null;

  private constructor() {
    this.store = localforage.createInstance({
      name: 'AlaanApp',
      storeName: 'device_identity'
    });
  }

  public static getInstance(): DeviceIdentityService {
    if (!DeviceIdentityService.instance) {
      DeviceIdentityService.instance = new DeviceIdentityService();
    }
    return DeviceIdentityService.instance;
  }

  /**
   * Initializes the persistent device identity keys.
   * Generates a key pair if one does not already exist.
   */
  async init(): Promise<string> {
    try {
      const storedPublicKey = await this.store.getItem<string>('publicKey');
      const storedPrivateKey = await this.store.getItem<string>('privateKey');

      if (storedPublicKey && storedPrivateKey) {
        this.cachedPublicKeyB64 = storedPublicKey;
        this.cachedPrivateKey = await this.importPrivateKey(storedPrivateKey);
        console.log('DeviceIdentityService: Loaded existing persistent cryptographic identity.');
        return storedPublicKey;
      }

      console.log('DeviceIdentityService: No identity found. Generating new persistent ECDSA key pair...');
      const keyPair = await window.crypto.subtle.generateKey(
        {
          name: 'ECDSA',
          namedCurve: 'P-256',
        },
        true, // extractable
        ['sign', 'verify']
      );

      // Export and save public key (SPKI format)
      const pubExported = await window.crypto.subtle.exportKey('spki', keyPair.publicKey);
      const pubBase64 = btoa(String.fromCharCode(...new Uint8Array(pubExported)));

      // Export and save private key (PKCS#8 format)
      const privExported = await window.crypto.subtle.exportKey('pkcs8', keyPair.privateKey);
      const privBase64 = btoa(String.fromCharCode(...new Uint8Array(privExported)));

      await this.store.setItem('publicKey', pubBase64);
      await this.store.setItem('privateKey', privBase64);

      this.cachedPublicKeyB64 = pubBase64;
      this.cachedPrivateKey = keyPair.privateKey;

      console.log('DeviceIdentityService: Successfully generated and saved new persistent identity.');
      return pubBase64;
    } catch (e) {
      console.error('DeviceIdentityService: Failed to initialize/generate identity keys', e);
      throw e;
    }
  }

  /**
   * Returns the Base64 representation of the persistent public key.
   */
  async getMyPublicKeyB64(): Promise<string> {
    if (this.cachedPublicKeyB64) {
      return this.cachedPublicKeyB64;
    }
    return await this.init();
  }

  /**
   * Signs a string message with the persistent private keys.
   */
  async signMessage(message: string): Promise<string> {
    if (!this.cachedPrivateKey) {
      await this.init();
    }
    if (!this.cachedPrivateKey) {
      throw new Error('DeviceIdentityService: Private key not loaded');
    }

    const encoder = new TextEncoder();
    const dataBuffer = encoder.encode(message);
    const signature = await window.crypto.subtle.sign(
      {
        name: 'ECDSA',
        hash: { name: 'SHA-256' },
      },
      this.cachedPrivateKey,
      dataBuffer
    );

    return btoa(String.fromCharCode(...new Uint8Array(signature)));
  }

  /**
   * Verifies a signature against a message and a public key.
   */
  async verifyMessage(message: string, signatureB64: string, publicKeyB64: string): Promise<boolean> {
    try {
      const pubKey = await this.importPublicKey(publicKeyB64);
      const encoder = new TextEncoder();
      const dataBuffer = encoder.encode(message);
      const signatureBuffer = new Uint8Array(
        atob(signatureB64).split('').map((c) => c.charCodeAt(0))
      );

      return await window.crypto.subtle.verify(
        {
          name: 'ECDSA',
          hash: { name: 'SHA-256' },
        },
        pubKey,
        signatureBuffer,
        dataBuffer
      );
    } catch (e) {
      console.error('DeviceIdentityService: Signature verification error', e);
      return false;
    }
  }

  /**
   * Handles Trust-On-First-Use (TOFU) verification of a peer device's key.
   */
  async verifyAndRecordPeerIdentity(
    peerName: string,
    remoteIdentityPubKeyB64: string
  ): Promise<'trusted' | 'new_peer' | 'untrusted_key_changed'> {
    try {
      const sanitizeName = peerName.trim();
      const peerStoreKey = `peer_key_${sanitizeName}`;
      const savedKey = await this.store.getItem<string>(peerStoreKey);

      if (!savedKey) {
        // First connection with this device ID / name - record it under TOFU
        await this.store.setItem(peerStoreKey, remoteIdentityPubKeyB64);
        console.log(`DeviceIdentityService: Recorded new trusted identity key for peer [${sanitizeName}].`);
        return 'new_peer';
      }

      if (savedKey === remoteIdentityPubKeyB64) {
        console.log(`DeviceIdentityService: Identity key for peer [${sanitizeName}] is verified and trusted.`);
        return 'trusted';
      } else {
        console.warn(`DeviceIdentityService: WARNING! Key mismatch for peer [${sanitizeName}]. Prev: ${savedKey.substring(0, 15)}... New: ${remoteIdentityPubKeyB64.substring(0, 15)}...`);
        return 'untrusted_key_changed';
      }
    } catch (e) {
      console.error('DeviceIdentityService: Error verifying peer identity', e);
      return 'untrusted_key_changed'; // Safe fallback
    }
  }

  /**
   * Reset/forget a stored peer identity to allow key rotation.
   */
  async forgetPeerIdentity(peerName: string): Promise<void> {
    const sanitizeName = peerName.trim();
    await this.store.removeItem(`peer_key_${sanitizeName}`);
    console.log(`DeviceIdentityService: Forgotten saved key for [${sanitizeName}]`);
  }

  // --- CRYPTO KEY IMPORT HELPERS ---

  private async importPrivateKey(b64Pkcs8: string): Promise<CryptoKey> {
    const privBuffer = new Uint8Array(
      atob(b64Pkcs8).split('').map((c) => c.charCodeAt(0))
    );
    return await window.crypto.subtle.importKey(
      'pkcs8',
      privBuffer,
      {
        name: 'ECDSA',
        namedCurve: 'P-256',
      },
      true,
      ['sign']
    );
  }

  private async importPublicKey(b64Spki: string): Promise<CryptoKey> {
    const pubBuffer = new Uint8Array(
      atob(b64Spki).split('').map((c) => c.charCodeAt(0))
    );
    return await window.crypto.subtle.importKey(
      'spki',
      pubBuffer,
      {
        name: 'ECDSA',
        namedCurve: 'P-256',
      },
      true,
      ['verify']
    );
  }
}

export const deviceIdentityService = DeviceIdentityService.getInstance();
