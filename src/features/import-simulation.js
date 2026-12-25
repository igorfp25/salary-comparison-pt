import { cloneProposal } from "../domain/proposal.js";
import { getMessages } from "../i18n/language.js";
import { inspectSimulationFile, readSimulationFile, SimulationFileError } from "../import/simulation.js";
import { createImportDialog } from "../ui/import-dialog.js";

const MAX_IMPORT_FILE_SIZE = 5 * 1024 * 1024;

/**
 * Connects file selection and user decisions to the in-memory simulation state.
 *
 * @param {object} options
 * @param {object} options.state - The in-memory application state.
 * @param {HTMLElement} options.openButton - Button that opens the file picker.
 * @param {HTMLInputElement} options.fileInput - Hidden file input.
 * @param {HTMLDialogElement} options.dialog - Dialog used for password, action and error prompts.
 * @param {() => void} options.render - Re-renders the application after state changes.
 */
export function initialiseSimulationImport({ state, openButton, fileInput, dialog, render }) {
  const importDialog = createImportDialog(dialog);

  openButton.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;

    try {
      if (file.size > MAX_IMPORT_FILE_SIZE) throw new SimulationFileError("fileTooLarge");

      const fileText = await file.text();
      const inspection = inspectSimulationFile(fileText);
      const password = inspection.requiresPassword ? await importDialog.requestPassword(file.name) : null;
      if (inspection.requiresPassword && password === null) return;

      const importedSimulation = await readSimulationFile(fileText, password);
      const action = await importDialog.requestAction(importedSimulation.proposals.length);
      if (action === "replace") {
        replaceSimulation(state, importedSimulation);
      } else if (action === "add") {
        addProposals(state, importedSimulation.proposals);
      } else {
        return;
      }

      render();
    } catch (error) {
      importDialog.showError(importErrorMessage(error));
    } finally {
      // Clear the picker so the same file can be selected again after cancellation or an error.
      fileInput.value = "";
    }
  });
}

/**
 * Applies the validated proposals and selection after replacement is confirmed.
 *
 * @param {object} state - The in-memory application state, updated in place.
 * @param {object} importedSimulation - A simulation returned by readSimulationFile.
 */
export function replaceSimulation(state, importedSimulation) {
  state.proposals = importedSimulation.proposals;
  state.selectedProposalId = importedSimulation.selectedProposalId;
}

/**
 * Adds fresh proposal copies, each keeping its own RNH settings, without changing the proposals
 * already in memory. Copies get new IDs so they can never collide with existing proposals.
 *
 * @param {object} state - The in-memory application state, updated in place.
 * @param {object[]} importedProposals - Validated proposals; must not be empty.
 */
export function addProposals(state, importedProposals) {
  const proposals = importedProposals.map((proposal) => cloneProposal(proposal));
  state.proposals.push(...proposals);
  state.selectedProposalId = proposals[0].id;
}

function importErrorMessage(error) {
  const { errors } = getMessages().importSimulation;
  if (error instanceof SimulationFileError) return errors[error.code] ?? errors.unknown;
  return errors.unknown;
}
