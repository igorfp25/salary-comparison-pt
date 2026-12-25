import { formatMessage } from "../i18n/format-message.js";
import { getMessages } from "../i18n/language.js";
import { escapeHtml } from "./html.js";

/**
 * Renders the import prompts, each in the language that is active when it opens.
 *
 * @param {HTMLDialogElement} dialog - The dialog element reused for every prompt.
 * @returns {{ requestPassword: (fileName: string) => Promise<string | null>,
 *   requestAction: (proposalCount: number) => Promise<"add" | "replace" | null>,
 *   showError: (message: string) => void }} Prompt functions; null means the user cancelled.
 */
export function createImportDialog(dialog) {
  return {
    requestPassword(fileName) {
      const copy = getMessages().importSimulation;
      dialog.innerHTML = `
        <form id="import-password-form" method="dialog">
          <h2 id="import-dialog-title">${copy.passwordTitle}</h2>
          <p class="dialog-note">${formatMessage(copy.passwordDescription, { fileName: escapeHtml(fileName) })}</p>
          <label>
            ${copy.password}
            <input id="import-password" type="password" autocomplete="current-password" required>
          </label>
          <div class="dialog-actions">
            <button id="cancel-import" type="button" class="secondary">${copy.cancel}</button>
            <button type="submit">${copy.continue}</button>
          </div>
        </form>
      `;

      return promptForPassword(dialog);
    },
    requestAction(proposalCount) {
      return promptForAction(dialog, proposalCount);
    },
    showError(message) {
      const copy = getMessages().importSimulation;
      dialog.innerHTML = `
        <form method="dialog">
          <h2 id="import-dialog-title">${copy.errorTitle}</h2>
          <p class="form-error">${escapeHtml(message)}</p>
          <div class="dialog-actions"><button type="submit">${copy.close}</button></div>
        </form>
      `;
      dialog.showModal();
    },
  };
}

function promptForPassword(dialog) {
  return new Promise((resolve) => {
    const form = dialog.querySelector("#import-password-form");
    const passwordInput = dialog.querySelector("#import-password");
    let password = null;

    dialog.addEventListener("close", () => {
      // The closed dialog stays in the page, so its form must not keep the password.
      form.reset();
      resolve(password);
    }, { once: true });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      password = passwordInput.value;
      dialog.close();
    });
    dialog.querySelector("#cancel-import").addEventListener("click", () => dialog.close());
    dialog.showModal();
  });
}

function promptForAction(dialog, proposalCount) {
  const copy = getMessages().importSimulation;
  return new Promise((resolve) => {
    let action = null;
    dialog.addEventListener("close", () => resolve(action), { once: true });

    function renderOptions() {
      const proposalDescription = proposalCount === 1
        ? copy.singleProposal
        : formatMessage(copy.multipleProposals, { count: proposalCount });
      const addLabel = proposalCount === 1 ? copy.addSingle : copy.addMultiple;

      dialog.innerHTML = `
        <form method="dialog">
          <h2 id="import-dialog-title">${copy.actionTitle}</h2>
          <p class="dialog-note">${proposalDescription}</p>
          <div class="import-actions">
            <button id="add-proposals" type="button" class="secondary">${addLabel}</button>
            <button id="replace-simulation" type="button">${copy.replace}</button>
          </div>
          <p class="dialog-note">${copy.addDescription}</p>
          <div class="dialog-actions"><button type="submit" class="secondary">${copy.cancel}</button></div>
        </form>
      `;

      dialog.querySelector("#add-proposals").addEventListener("click", () => {
        action = "add";
        dialog.close();
      });
      dialog.querySelector("#replace-simulation").addEventListener("click", renderReplaceConfirmation);
    }

    function renderReplaceConfirmation() {
      dialog.innerHTML = `
        <form method="dialog">
          <h2 id="import-dialog-title">${copy.replaceConfirmationTitle}</h2>
          <p class="sensitive-data-warning">${copy.replaceConfirmationDescription}</p>
          <div class="dialog-actions">
            <button id="back-to-import-options" type="button" class="secondary">${copy.back}</button>
            <button id="confirm-replace" type="button">${copy.confirmReplace}</button>
          </div>
        </form>
      `;

      dialog.querySelector("#back-to-import-options").addEventListener("click", renderOptions);
      dialog.querySelector("#confirm-replace").addEventListener("click", () => {
        action = "replace";
        dialog.close();
      });
    }

    renderOptions();
    dialog.showModal();
  });
}
