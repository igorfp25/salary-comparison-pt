import assert from "node:assert/strict";
import test from "node:test";

import { pt } from "../../src/i18n/pt.js";
import { createExportDialog } from "../../src/ui/export-dialog.js";

// Provides the elements the dialog looks up after rendering, with only the behaviour it uses.
function createDialogDouble() {
  const listeners = new Map();
  const element = (id, properties = {}) => ({
    id,
    hidden: false,
    disabled: false,
    required: false,
    checked: false,
    value: "",
    textContent: "",
    addEventListener: (name, listener) => listeners.set(`${id}:${name}`, listener),
    ...properties,
  });
  const elements = {
    "#export-form": element("export-form"),
    "#encrypt-export": element("encrypt-export"),
    // Mirrors the hidden attribute in the dialog's markup.
    "#password-fields": element("password-fields", { hidden: true }),
    "#export-password": element("export-password"),
    "#export-password-confirmation": element("export-password-confirmation"),
    "#export-error": element("export-error", { hidden: true }),
    "#submit-export": element("submit-export"),
    "#cancel-export": element("cancel-export"),
  };
  // Like HTMLFormElement.reset(): restores every control's default value.
  elements["#export-form"].reset = () => {
    elements["#encrypt-export"].checked = false;
    elements["#export-password"].value = "";
    elements["#export-password-confirmation"].value = "";
  };
  const dialog = {
    innerHTML: "",
    open: false,
    querySelector: (selector) => elements[selector],
    showModal() {
      dialog.open = true;
    },
    close() {
      dialog.open = false;
    },
  };
  // Calls the listener registered on an element and returns its result, so async handlers can be awaited.
  const dispatch = (id, name, event = {}) => listeners.get(`${id}:${name}`)(event);
  return { dialog, elements, dispatch };
}

function openDialog() {
  const double = createDialogDouble();
  const exportDialog = createExportDialog(double.dialog, pt.exportSimulation);
  exportDialog.open();
  return { ...double, exportDialog };
}

function setPasswordProtection({ elements, dispatch }, enabled) {
  elements["#encrypt-export"].checked = enabled;
  dispatch("encrypt-export", "change");
}

const submitEvent = { preventDefault() {} };

test("the export dialog renders its password fields hidden, behind an unticked protection option", () => {
  const { dialog } = openDialog();

  assert.match(dialog.innerHTML, /<input id="encrypt-export" type="checkbox">/);
  assert.match(dialog.innerHTML, /<div id="password-fields" class="password-fields" hidden>/);
});

test("password fields are shown and required only while password protection is selected", () => {
  const dialogDouble = openDialog();
  const { elements } = dialogDouble;
  const fields = elements["#password-fields"];
  const passwordInputs = [elements["#export-password"], elements["#export-password-confirmation"]];
  assert.equal(fields.hidden, true);

  setPasswordProtection(dialogDouble, true);
  assert.equal(fields.hidden, false);
  assert.deepEqual(passwordInputs.map((input) => input.required), [true, true]);

  setPasswordProtection(dialogDouble, false);
  assert.equal(fields.hidden, true);
  assert.deepEqual(passwordInputs.map((input) => input.required), [false, false]);
});

test("reopening the export dialog clears the password and hides its fields again", () => {
  const dialogDouble = openDialog();
  const { dialog, elements, dispatch, exportDialog } = dialogDouble;
  setPasswordProtection(dialogDouble, true);
  elements["#export-password"].value = "a-long-password";

  dispatch("cancel-export", "click");
  assert.equal(dialog.open, false);

  exportDialog.open();
  assert.equal(dialog.open, true);
  assert.equal(elements["#encrypt-export"].checked, false);
  assert.equal(elements["#export-password"].value, "");
  assert.equal(elements["#password-fields"].hidden, true);
  assert.equal(elements["#export-password"].required, false);
});

test("the export receives a password only when password protection is selected", async () => {
  const dialogDouble = openDialog();
  const { elements, dispatch, exportDialog } = dialogDouble;
  const submissions = [];
  exportDialog.onSubmit(async (values) => {
    submissions.push(values);
  });

  // A password typed while protection is off is not used.
  elements["#export-password"].value = "typed-but-unused";
  await dispatch("export-form", "submit", submitEvent);

  setPasswordProtection(dialogDouble, true);
  elements["#export-password"].value = "a-long-password";
  elements["#export-password-confirmation"].value = "a-long-password";
  await dispatch("export-form", "submit", submitEvent);

  assert.deepEqual(submissions, [
    { password: null, passwordConfirmation: "" },
    { password: "a-long-password", passwordConfirmation: "a-long-password" },
  ]);
});

test("export failures are explained inside the dialog and the download button works again", async () => {
  const { elements, dispatch, exportDialog } = openDialog();
  exportDialog.onSubmit(async () => {
    throw new Error(pt.exportSimulation.passwordMismatch);
  });

  await dispatch("export-form", "submit", submitEvent);

  assert.equal(elements["#export-error"].hidden, false);
  assert.equal(elements["#export-error"].textContent, pt.exportSimulation.passwordMismatch);
  assert.equal(elements["#submit-export"].disabled, false);
});

test("a second submission while an export is still being prepared is ignored", async () => {
  const { elements, dispatch, exportDialog } = openDialog();
  let calls = 0;
  let finishExport;
  exportDialog.onSubmit(() => {
    calls += 1;
    return new Promise((resolve) => {
      finishExport = resolve;
    });
  });

  const firstSubmission = dispatch("export-form", "submit", submitEvent);
  await dispatch("export-form", "submit", submitEvent);
  assert.equal(calls, 1);
  assert.equal(elements["#submit-export"].disabled, true);

  finishExport();
  await firstSubmission;
  assert.equal(elements["#submit-export"].disabled, false);
});
