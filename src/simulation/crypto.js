import { PBKDF2_ITERATIONS } from "./file-format.js";

// Byte lengths of the random values stored in encrypted exports. A 12-byte IV is the
// recommended size for AES-GCM; a 16-byte salt keeps derived keys unique per export.
export const SALT_LENGTH = 16;
export const IV_LENGTH = 12;
// AES-GCM appends a 16-byte authentication tag, so shorter ciphertexts are always invalid.
export const MIN_CIPHERTEXT_LENGTH = 16;

/**
 * Derives a non-exportable AES-256-GCM key from a password with PBKDF2-SHA-256.
 *
 * Export and import must derive keys identically, so both call this single implementation.
 *
 * @param {string} password - The user's password; it is never stored.
 * @param {Uint8Array} salt - Random salt stored alongside the ciphertext.
 * @param {"encrypt" | "decrypt"} usage - The operation the key is allowed to perform.
 * @returns {Promise<CryptoKey>} The derived key.
 */
export async function deriveSimulationKey(password, salt, usage) {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    [usage],
  );
}

/**
 * Converts binary values to JSON-safe Base64 text.
 *
 * @param {Uint8Array} bytes - The bytes to encode.
 * @returns {string} The Base64 representation.
 */
export function bytesToBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/**
 * Decodes Base64 text into bytes.
 *
 * @param {string} value - Base64 text.
 * @returns {Uint8Array} The decoded bytes.
 * @throws {DOMException} When the text is not valid Base64.
 */
export function base64ToBytes(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
