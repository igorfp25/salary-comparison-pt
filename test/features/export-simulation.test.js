import assert from "node:assert/strict";
import { resolveObjectURL } from "node:buffer";
import test, { afterEach } from "node:test";

import { initialiseSimulationExport, validatePassword } from "../../src/features/export-simulation.js";
import { en } from "../../src/i18n/en.js";
import { setLanguage } from "../../src/i18n/language.js";
import { pt } from "../../src/i18n/pt.js";
import { ENCRYPTED_SIMULATION_FILE_FORMAT, SIMULATION_FILE_FORMAT } from "../../src/simulation/file-format.js";

const copy = { passwordMismatch: "mismatch", passwordMinimum: "too short" };

afterEach(() => setLanguage("pt"));

function createElement() {
  const listeners = new Map();
  return {
    addEventListener: (name, listener) => listeners.set(name, listener),
    // Returns the listener's result, so an export can be awaited.
    dispatch: (name, event = { preventDefault() {} }) => listeners.get(name)(event),
    reset() {},
  };
}

// Connects the export to a button and a dialog. Like in the browser, rendering the dialog replaces
// its elements, so nothing set on one form, such as a disabled button, carries over to the next.
function createExportPage() {
  let markup = "";
  let elements = new Map();
  const dialog = {
    open: false,
    get innerHTML() {
      return markup;
    },
    set innerHTML(html) {
      markup = html;
      elements = new Map();
    },
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, createElement());
      return elements.get(selector);
    },
    addEventListener() {},
    showModal() {
      dialog.open = true;
    },
    close() {
      dialog.open = false;
    },
  };
  const openButton = createElement();
  initialiseSimulationExport({ state: { proposals: [], selectedProposalId: null }, openButton, dialog });
  return { openButton, dialog };
}

// Submits the open form, with password protection when a password is given.
function submitExport(dialog, password = null, passwordConfirmation = password) {
  dialog.querySelector("#encrypt-export").checked = password !== null;
  dialog.querySelector("#export-password").value = password;
  dialog.querySelector("#export-password-confirmation").value = passwordConfirmation;
  return dialog.querySelector("#export-form").dispatch("submit");
}

// Node has no page to download files with; this one keeps their contents instead of saving them.
function recordDownloads(t) {
  const downloads = [];
  globalThis.window = { setTimeout };
  globalThis.document = {
    body: { append() {} },
    createElement: () => ({
      click() {
        downloads.push(resolveObjectURL(this.href));
      },
      remove() {},
    }),
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
  });
  return downloads;
}

test("export passwords must match their confirmation", () => {
  assert.throws(() => validatePassword("long-enough-password", "different-password", copy), { message: "mismatch" });
});

test("export passwords must have at least 12 characters", () => {
  assert.throws(() => validatePassword("short", "short", copy), { message: "too short" });
  assert.throws(() => validatePassword("12345678901", "12345678901", copy), { message: "too short" });
  assert.doesNotThrow(() => validatePassword("123456789012", "123456789012", copy));
});

test("the export dialog opens in the active language, even when it was opened before in another one", () => {
  const { openButton, dialog } = createExportPage();

  openButton.dispatch("click");
  assert.ok(dialog.innerHTML.includes(`>${pt.exportSimulation.title}</h2>`));

  setLanguage("en");
  openButton.dispatch("click");
  assert.ok(dialog.innerHTML.includes(`>${en.exportSimulation.title}</h2>`));
});

test("an export is downloaded, encrypted only when it has a password, and closes the dialog", async (t) => {
  const downloads = recordDownloads(t);
  const { openButton, dialog } = createExportPage();

  for (const password of [null, "a-long-password"]) {
    openButton.dispatch("click");
    assert.equal(dialog.open, true);
    await submitExport(dialog, password);
    assert.equal(dialog.open, false);
  }

  const files = await Promise.all(downloads.map((download) => download.text()));
  assert.deepEqual(
    files.map((text) => JSON.parse(text).format),
    [SIMULATION_FILE_FORMAT, ENCRYPTED_SIMULATION_FILE_FORMAT],
  );
});

test("the export dialog does not open again until the export being encrypted has ended", async (t) => {
  const downloads = recordDownloads(t);
  const { openButton, dialog } = createExportPage();

  openButton.dispatch("click");
  const exportEnded = submitExport(dialog, "a-long-password");
  // The user can still close the dialog, for example with the Escape key.
  dialog.close();
  openButton.dispatch("click");
  assert.equal(dialog.open, false);

  await exportEnded;
  assert.equal(downloads.length, 1);
  openButton.dispatch("click");
  assert.equal(dialog.open, true);
});

test("the export dialog can be opened again after an export that failed", async () => {
  const { openButton, dialog } = createExportPage();

  openButton.dispatch("click");
  await submitExport(dialog, "a-long-password", "another-password");
  assert.equal(dialog.querySelector("#export-error").textContent, pt.exportSimulation.passwordMismatch);
  dialog.close();

  openButton.dispatch("click");
  assert.equal(dialog.open, true);
});
