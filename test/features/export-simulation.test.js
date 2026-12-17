import assert from "node:assert/strict";
import test from "node:test";

import { validatePassword } from "../../src/features/export-simulation.js";

const copy = { passwordMismatch: "mismatch", passwordMinimum: "too short" };

test("export passwords must match their confirmation", () => {
  assert.throws(() => validatePassword("long-enough-password", "different-password", copy), { message: "mismatch" });
});

test("export passwords must have at least 12 characters", () => {
  assert.throws(() => validatePassword("short", "short", copy), { message: "too short" });
  assert.throws(() => validatePassword("12345678901", "12345678901", copy), { message: "too short" });
  assert.doesNotThrow(() => validatePassword("123456789012", "123456789012", copy));
});
