import { getMessages } from "../i18n/language.js";

/**
 * Manages the export dialog. Its form is rendered each time it opens, so it always starts empty and
 * in the active language.
 *
 * @param {HTMLDialogElement} dialog - The export dialog element.
 * @param {(values: { password: string | null, passwordConfirmation: string }) => Promise<void>} onSubmit -
 *   Runs the export. The dialog closes when it succeeds and shows the error when it fails.
 * @returns {{ open: () => void }} Opens the dialog, unless an export is still in progress.
 */
export function createExportDialog(dialog, onSubmit) {
  // Password derivation takes a noticeable moment, and the user can close the dialog meanwhile.
  // Until the export ends, the form cannot be submitted or opened again, so one submission
  // produces exactly one download.
  let submitting = false;

  // The closed dialog stays in the page, so its form must not keep the password. This event also
  // covers the Cancel button and the Escape key.
  dialog.addEventListener("close", () => dialog.querySelector("#export-form").reset());

  return {
    open() {
      if (submitting) return;

      const copy = getMessages().exportSimulation;
      dialog.innerHTML = renderExportForm(copy);

      const form = dialog.querySelector("#export-form");
      const encryptExport = dialog.querySelector("#encrypt-export");
      const passwordFields = dialog.querySelector("#password-fields");
      const password = dialog.querySelector("#export-password");
      const passwordConfirmation = dialog.querySelector("#export-password-confirmation");
      const error = dialog.querySelector("#export-error");
      const submitButton = dialog.querySelector("#submit-export");

      encryptExport.addEventListener("change", () => {
        passwordFields.hidden = !encryptExport.checked;
        password.required = encryptExport.checked;
        passwordConfirmation.required = encryptExport.checked;
        error.hidden = true;
      });

      dialog.querySelector("#cancel-export").addEventListener("click", () => {
        dialog.close();
      });

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (submitting) return;
        submitting = true;
        submitButton.disabled = true;
        error.hidden = true;
        try {
          await onSubmit({
            password: encryptExport.checked ? password.value : null,
            passwordConfirmation: passwordConfirmation.value,
          });
          dialog.close();
        } catch (submissionError) {
          // Surface expected validation or encryption failures without closing the dialog.
          error.textContent = submissionError instanceof Error ? submissionError.message : copy.unknownError;
          error.hidden = false;
        } finally {
          submitting = false;
          submitButton.disabled = false;
        }
      });

      dialog.showModal();
    },
  };
}

function renderExportForm(copy) {
  return `
    <form id="export-form" method="dialog">
      <h2 id="export-dialog-title">${copy.title}</h2>
      <p class="sensitive-data-warning">
        <strong>${copy.sensitiveDataHeading}</strong> ${copy.sensitiveDataWarning}
      </p>
      <p class="dialog-note">${copy.privacyNote}</p>
      <label class="toggle-row export-password-toggle">
        <input id="encrypt-export" type="checkbox">
        ${copy.passwordProtection}
      </label>
      <div id="password-fields" class="password-fields" hidden>
        <label>
          ${copy.password}
          <input id="export-password" type="password" minlength="12" autocomplete="new-password">
        </label>
        <label>
          ${copy.passwordConfirmation}
          <input id="export-password-confirmation" type="password" minlength="12" autocomplete="new-password">
        </label>
        <p class="dialog-note">${copy.passwordNote}</p>
      </div>
      <p id="export-error" class="form-error" role="alert" hidden></p>
      <div class="dialog-actions">
        <button id="cancel-export" type="button" class="secondary">${copy.cancel}</button>
        <button id="submit-export" type="submit">${copy.download}</button>
      </div>
    </form>
  `;
}
