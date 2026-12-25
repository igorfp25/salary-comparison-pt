import assert from "node:assert/strict";
import test from "node:test";

import { createImportDialog } from "../../src/ui/import-dialog.js";

// Opens the password prompt in a dialog that provides only the elements and behaviour it uses.
function openPasswordPrompt() {
  const listeners = new Map();
  const element = (id) => ({ value: "", addEventListener: (name, listener) => listeners.set(`${id}:${name}`, listener) });
  const elements = {
    "#import-password-form": element("form"),
    "#import-password": element("password"),
    "#cancel-import": element("cancel"),
  };
  const passwordInput = elements["#import-password"];
  elements["#import-password-form"].reset = () => {
    passwordInput.value = "";
  };
  const dialog = {
    innerHTML: "",
    querySelector: (selector) => elements[selector],
    addEventListener: (name, listener) => listeners.set(`dialog:${name}`, listener),
    showModal() {},
    close: () => listeners.get("dialog:close")(),
  };

  const answer = createImportDialog(dialog).requestPassword("simulation.json");
  const dispatch = (id, name) => listeners.get(`${id}:${name}`)({ preventDefault() {} });
  return { dialog, passwordInput, answer, dispatch };
}

test("the import password prompt returns the password and leaves none in its form", async () => {
  const { passwordInput, answer, dispatch } = openPasswordPrompt();
  passwordInput.value = "a-long-password";

  dispatch("form", "submit");

  assert.equal(await answer, "a-long-password");
  assert.equal(passwordInput.value, "");
});

test("closing the import password prompt returns no password and leaves none in its form", async () => {
  const closings = {
    "Cancel button": ({ dispatch }) => dispatch("cancel", "click"),
    // The browser closes the dialog itself, without using any of its buttons.
    "Escape key": ({ dialog }) => dialog.close(),
  };

  for (const [name, closeDialog] of Object.entries(closings)) {
    const prompt = openPasswordPrompt();
    prompt.passwordInput.value = "a-long-password";

    closeDialog(prompt);

    assert.equal(await prompt.answer, null, name);
    assert.equal(prompt.passwordInput.value, "", name);
  }
});
