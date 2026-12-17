import { socialSecurityPt } from "../data/social-security-pt.js";
import { bytesToBase64, deriveSimulationKey, IV_LENGTH, SALT_LENGTH } from "../simulation/crypto.js";
import {
  ENCRYPTED_SIMULATION_FILE_FORMAT,
  PBKDF2_ITERATIONS,
  SIMULATION_FILE_FORMAT,
  SIMULATION_FILE_VERSION,
} from "../simulation/file-format.js";

/**
 * Creates a versioned snapshot containing every proposal and the shared calculation settings.
 *
 * @param {object} state - The in-memory application state.
 * @returns {object} A plain, JSON-serialisable export.
 */
export function createSimulationExport(state) {
  return {
    format: SIMULATION_FILE_FORMAT,
    version: SIMULATION_FILE_VERSION,
    exportedAt: new Date().toISOString(),
    simulation: {
      rnhEnabled: state.rnhEnabled,
      rnhLimit: state.rnhLimit,
      // Part of file-format version 1. The app always applies the statutory rate, but the field
      // is still written so files stay readable by earlier versions of the app.
      socialSecurityRate: socialSecurityPt.employeeRate,
      proposals: state.proposals,
      selectedProposalId: state.selectedProposalId,
    },
  };
}

/**
 * Encrypts a snapshot locally with AES-GCM; the password is never written to the export.
 *
 * @param {object} simulationExport - A snapshot from createSimulationExport.
 * @param {string} password - The user's password.
 * @returns {Promise<object>} The encrypted export envelope.
 */
export async function createEncryptedSimulationExport(simulationExport, password) {
  if (!crypto.subtle) {
    throw new Error("Encryption not supported for this browser.");
  }

  // Fresh random values ensure that repeated exports with the same password have different ciphertexts.
  const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const key = await deriveSimulationKey(password, salt, "encrypt");
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(JSON.stringify(simulationExport)),
  );

  // Store only the parameters required for a future local decryption operation.
  return {
    format: ENCRYPTED_SIMULATION_FILE_FORMAT,
    version: SIMULATION_FILE_VERSION,
    encryption: {
      algorithm: "AES-GCM",
      kdf: "PBKDF2",
      hash: "SHA-256",
      iterations: PBKDF2_ITERATIONS,
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
    },
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
  };
}

/**
 * Triggers a browser download without uploading or persisting the exported content.
 *
 * @param {object} data - JSON-serialisable content.
 * @param {string} filename - Suggested download filename.
 */
export function downloadJson(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  // Defer revocation until the browser has started consuming the temporary object URL.
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
