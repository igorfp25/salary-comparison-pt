import { createEncryptedSimulationExport, createSimulationExport, downloadJson } from "../export/simulation.js";
import { formatMessage } from "../i18n/format-message.js";
import { getMessages } from "../i18n/language.js";
import { createExportDialog } from "../ui/export-dialog.js";

/**
 * Connects the export UI with the current in-memory simulation state.
 *
 * @param {object} options
 * @param {object} options.state - The in-memory application state.
 * @param {HTMLElement} options.openButton - Button that opens the export dialog.
 * @param {HTMLDialogElement} options.dialog - The export dialog element.
 */
export function initialiseSimulationExport({ state, openButton, dialog }) {
  const exportDialog = createExportDialog(dialog, (values) => exportSimulation(state, values));
  openButton.addEventListener("click", () => exportDialog.open());
}

async function exportSimulation(state, { password, passwordConfirmation }) {
  const copy = getMessages().exportSimulation;
  // Build a fresh snapshot at submission time so the file reflects every visible proposal.
  const simulationExport = createSimulationExport(state);
  if (password !== null) {
    validatePassword(password, passwordConfirmation, copy);
    const encryptedExport = await encryptOrExplain(simulationExport, password, copy);
    downloadJson(encryptedExport, exportFilename(copy.protectedFilename));
  } else {
    downloadJson(simulationExport, exportFilename(copy.filename));
  }
}

/**
 * Prevents users from creating an encrypted export they cannot later decrypt.
 *
 * @param {string} password - The chosen password.
 * @param {string} passwordConfirmation - The repeated password.
 * @param {{ passwordMismatch: string, passwordMinimum: string }} copy - Localised error messages.
 * @throws {Error} With a localised message when the passwords differ or are too short.
 */
export function validatePassword(password, passwordConfirmation, copy) {
  if (password !== passwordConfirmation) {
    throw new Error(copy.passwordMismatch);
  }
  if (password.length < 12) {
    throw new Error(copy.passwordMinimum);
  }
}

// Encryption failures come from the browser in English and without context; show localised copy instead.
async function encryptOrExplain(simulationExport, password, copy) {
  if (!globalThis.crypto?.subtle) throw new Error(copy.encryptionUnsupported);
  try {
    return await createEncryptedSimulationExport(simulationExport, password);
  } catch {
    throw new Error(copy.unknownError);
  }
}

// Uses an ISO date to create a predictable, filesystem-safe default filename.
function exportFilename(template) {
  return `${formatMessage(template, { date: new Date().toISOString().slice(0, 10) })}.json`;
}
