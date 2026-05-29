import CryptoJS from 'crypto-js';
import { normalizePagerCode } from '../utils/crypto';

/**
 * Service to handle ID generation from passwords securely.
 */

/**
 * Generates a secure, deterministic Peer ID from a user-provided password.
 * This uses SHA256 to make brute-force attacks much more difficult.
 * The actual password is never sent over the network.
 * @param password The user-provided password.
 * @returns A promise that resolves to the generated Peer ID.
 */
export const generatePeerId = async (password: string): Promise<string> => {
  // 1. Normalize and clean the input to prevent common user errors.
  const normalized = normalizePagerCode(password);
  
  if (!normalized) throw new Error("Password cannot be empty");

  // Use CryptoJS for consistent hashing across all environments (even without crypto.subtle)
  const salt = 'alaan-app-static-salt-v1';
  const hashHex = CryptoJS.SHA256(normalized + salt).toString(CryptoJS.enc.Hex);
  
  // 6. Use the full hash for the Peer ID to maximize uniqueness and minimize collisions.
  //    The prefix makes it clear where the ID comes from.
  const peerId = `alaan-app-${hashHex}`;
  console.log(`SESSION_SERVICE: Generated Peer ID for '${password}': ${peerId.substring(0, 15)}...`);
  return peerId;
};