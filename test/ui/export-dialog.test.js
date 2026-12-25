import assert from "node:assert/strict";
import test from "node:test";

import { pt } from "../../src/i18n/pt.js";
import { createExportDialog } from "../../src/ui/export-dialog.js";

// Provides the elements the dialog looks up after rendering, with only the behaviour it uses.
function createElements(listeners) {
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
  return elements;
}

// Like in the browser, rendering the dialog replaces its elements, so `elements` is always the
// current form's.
function createDialogDouble() {
  const listeners = new Map();
  // The dialog itself is never replaced, so it keeps its listeners when it is rendered again.
  const dialogListeners = new Map();
  let markup = "";
  const double = {
    elements: {},
    dialog: {
      open: false,
      get innerHTML() {
        return markup;
      },
      set innerHTML(html) {
        markup = html;
        listeners.clear();
        double.elements = createElements(listeners);
      },
      querySelector: (selector) => double.elements[selector],
      addEventListener: (name, listener) => dialogListeners.set(name, listener),
      showModal() {
        double.dialog.open = true;
      },
      close() {
        double.dialog.open = false;
        dialogListeners.get("close")?.();
      },
    },
    // Calls the listener registered on an element and returns its result, so async handlers can be awaited.
    dispatch: (id, name, event = {}) => listeners.get(`${id}:${name}`)(event),
  };
  return double;
}

function openDialog(onSubmit = async () => {}) {
  const double = createDialogDouble();
  double.exportDialog = createExportDialog(double.dialog, onSubmit);
  double.exportDialog.open();
  return double;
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
  const { dialog, dispatch, exportDialog } = dialogDouble;
  setPasswordProtection(dialogDouble, true);
  dialogDouble.elements["#export-password"].value = "a-long-password";

  dispatch("cancel-export", "click");
  assert.equal(dialog.open, false);

  exportDialog.open();
  const { elements } = dialogDouble;
  assert.equal(dialog.open, true);
  assert.equal(elements["#encrypt-export"].checked, false);
  assert.equal(elements["#export-password"].value, "");
  assert.equal(elements["#password-fields"].hidden, true);
  assert.equal(elements["#export-password"].required, false);
});

test("closing the export dialog without exporting leaves no password in its form", () => {
  const closings = {
    "Cancel button": ({ dispatch }) => dispatch("cancel-export", "click"),
    // The browser closes the dialog itself, without using any of its buttons.
    "Escape key": ({ dialog }) => dialog.close(),
  };

  for (const [name, closeDialog] of Object.entries(closings)) {
    const dialogDouble = openDialog();
    const { dialog, elements } = dialogDouble;
    setPasswordProtection(dialogDouble, true);
    elements["#export-password"].value = "a-long-password";
    elements["#export-password-confirmation"].value = "a-long-password";

    closeDialog(dialogDouble);

    assert.equal(dialog.open, false, name);
    assert.equal(elements["#export-password"].value, "", name);
    assert.equal(elements["#export-password-confirmation"].value, "", name);
  }
});

test("the export receives a password only when password protection is selected", async () => {
  const submissions = [];
  const dialogDouble = openDialog(async (values) => {
    submissions.push(values);
  });

  // A password typed while protection is off is not used.
  dialogDouble.elements["#export-password"].value = "typed-but-unused";
  await dialogDouble.dispatch("export-form", "submit", submitEvent);

  dialogDouble.exportDialog.open();
  setPasswordProtection(dialogDouble, true);
  dialogDouble.elements["#export-password"].value = "a-long-password";
  dialogDouble.elements["#export-password-confirmation"].value = "a-long-password";
  await dialogDouble.dispatch("export-form", "submit", submitEvent);

  assert.deepEqual(submissions, [
    { password: null, passwordConfirmation: "" },
    { password: "a-long-password", passwordConfirmation: "a-long-password" },
  ]);
});

test("a finished export closes the dialog and leaves no password in its form", async () => {
  const dialogDouble = openDialog();
  const { dialog, elements, dispatch } = dialogDouble;
  setPasswordProtection(dialogDouble, true);
  elements["#export-password"].value = "a-long-password";
  elements["#export-password-confirmation"].value = "a-long-password";

  await dispatch("export-form", "submit", submitEvent);

  assert.equal(dialog.open, false);
  assert.equal(elements["#export-password"].value, "");
  assert.equal(elements["#export-password-confirmation"].value, "");
});

test("export failures are explained inside the dialog and the download button works again", async () => {
  const { dialog, elements, dispatch } = openDialog(async () => {
    throw new Error(pt.exportSimulation.passwordMismatch);
  });

  await dispatch("export-form", "submit", submitEvent);

  assert.equal(dialog.open, true);
  assert.equal(elements["#export-error"].hidden, false);
  assert.equal(elements["#export-error"].textContent, pt.exportSimulation.passwordMismatch);
  assert.equal(elements["#submit-export"].disabled, false);
});

test("a second submission while an export is still being prepared is ignored", async () => {
  let calls = 0;
  let finishExport;
  const { elements, dispatch } = openDialog(() => {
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
