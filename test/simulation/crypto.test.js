import assert from "node:assert/strict";
import test from "node:test";

import { base64ToBytes, bytesToBase64, deriveSimulationKey, SALT_LENGTH } from "../../src/simulation/crypto.js";

test("Base64 helpers round-trip every byte value", () => {
  const bytes = Uint8Array.from({ length: 256 }, (_, index) => index);

  assert.deepEqual(base64ToBytes(bytesToBase64(bytes)), bytes);
});

test("Base64 decoding rejects invalid text", () => {
  assert.throws(() => base64ToBytes("not base64!"));
});

test("derived keys are non-extractable AES-256-GCM keys limited to the requested usage", async () => {
  const salt = new Uint8Array(SALT_LENGTH);
  const key = await deriveSimulationKey("test-password", salt, "encrypt");

  assert.equal(key.algorithm.name, "AES-GCM");
  assert.equal(key.algorithm.length, 256);
  assert.equal(key.extractable, false);
  assert.deepEqual(key.usages, ["encrypt"]);
});

test("the same password and salt derive interchangeable encryption and decryption keys", async () => {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encryptKey = await deriveSimulationKey("test-password", salt, "encrypt");
  const decryptKey = await deriveSimulationKey("test-password", salt, "decrypt");

  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, encryptKey, new TextEncoder().encode("salary"));
  const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, decryptKey, ciphertext);

  assert.equal(new TextDecoder().decode(plaintext), "salary");
});
