import { calculateProposal } from "./calculator.js";
import {
  cloneProposal,
  createDeductionItem,
  createIncomeItem,
  createProposal,
  irsProfileForTable,
} from "./domain/proposal.js";
import { giveDefaultName } from "./features/default-names.js";
import { initialiseSimulationExport } from "./features/export-simulation.js";
import { initialiseSimulationImport } from "./features/import-simulation.js";
import { initialiseLanguageSwitch } from "./features/switch-language.js";
import { initialiseCollapsiblePanel } from "./ui/collapsible-panel.js";
import { renderPreservingFocus } from "./ui/focus.js";
import { controlDisplayValue, readControlValue } from "./ui/form-values.js";
import { renderInputCard, updateItemTotals } from "./ui/input-card.js";
import { openIrsTableDialog } from "./ui/irs-table-dialog.js";
import {
  createDetailPreferences,
  initialiseDetailedResultControls,
  renderDetailedResults,
  renderSummaryResults,
} from "./ui/output-cards.js";
import { renderProposalTabs } from "./ui/proposal-tabs.js";
import { renderStaticText } from "./ui/static-text.js";

// Initialise the two comparison examples shown when the application first loads.
const currentProposal = { ...createProposal(), baseSalary: 1500 };
const newProposal = { ...createProposal(), baseSalary: 2000 };
giveDefaultName(currentProposal, { example: "current" });
giveDefaultName(newProposal, { example: "newOffer" });

// The complete application state remains in memory and is never persisted automatically.
// Each proposal carries its own withholding table, dependants and RNH setting; the statutory
// Social Security rate is read from src/data by the calculator rather than stored here.
const state = {
  proposals: [currentProposal, newProposal],
  selectedProposalId: currentProposal.id,
};

// Presentation-only state of the detail tables (selected view, collapsed proposals). Kept outside
// the simulation state so it is never exported, and so it survives the frequent result re-renders.
const detailPreferences = createDetailPreferences();

// After removing an item, the focus moves to the button that adds one, so it is not lost.
const FOCUS_AFTER_REMOVAL = Object.freeze({
  "remove-income": "add-income",
  "remove-deduction": "add-deduction",
});

const form = document.querySelector("#proposal-form");
const proposalTabs = document.querySelector("#proposal-tabs");
const summaryResults = document.querySelector("#summary-results");
const detailedResults = document.querySelector("#detailed-results");
const duplicateProposalButton = document.querySelector("#duplicate-proposal");
const removeProposalButton = document.querySelector("#remove-proposal");
const irsTableDialog = document.querySelector("#irs-table-dialog");

initialiseDetailedResultControls(detailedResults, detailPreferences);

initialiseCollapsiblePanel({
  panel: document.querySelector("#configuration-panel"),
  content: document.querySelector("#configuration-content"),
  toggle: document.querySelector("#toggle-configuration"),
  expandedLabel: document.querySelector("#hide-configuration-label"),
  collapsedLabel: document.querySelector("#show-configuration-label"),
});

// The export feature receives the current state as a dependency.
initialiseSimulationExport({
  state,
  openButton: document.querySelector("#open-export"),
  dialog: document.querySelector("#export-dialog"),
});

duplicateProposalButton.addEventListener("click", () => {
  // Cloning preserves the current proposal's inputs while assigning independent identifiers.
  const proposal = cloneProposal(selectedProposal());
  giveDefaultName(proposal, { number: state.proposals.length + 1 });
  state.proposals.push(proposal);
  state.selectedProposalId = proposal.id;
  render();
});

removeProposalButton.addEventListener("click", () => {
  if (state.proposals.length === 1) return;
  const hadFocus = document.activeElement === removeProposalButton;
  state.proposals = state.proposals.filter((proposal) => proposal.id !== state.selectedProposalId);
  state.selectedProposalId = state.proposals[0].id;
  render();

  // Removing the second-to-last proposal disables this button, which drops the focus to the page;
  // the neighbouring button keeps keyboard users in the toolbar.
  if (hadFocus && removeProposalButton.disabled) duplicateProposalButton.focus();
});

proposalTabs.addEventListener("change", (event) => {
  if (event.target.name !== "selected-proposal") return;
  state.selectedProposalId = event.target.value;
  render();
});

// Typing updates every result immediately but leaves the editor's fields alone, so the caret and
// the focus stay where the user is typing.
form.addEventListener("input", (event) => {
  const target = event.target;
  if (!isTypedField(target)) return;
  updateProposalField(target);
  renderResults();
});

form.addEventListener("change", (event) => {
  const target = event.target;
  if (!target.name) return;
  if (target.type === "number") {
    // Typing is never interrupted; once the field is committed it shows the value actually used.
    target.value = controlDisplayValue(target, readControlValue(target, selectedProposal()));
    return;
  }
  if (isTypedField(target)) return;

  // Selects, checkboxes and radio buttons can change which fields the editor shows, so the whole
  // view re-renders. Changing the income type resets its type-specific defaults but keeps its
  // identity and label. Changing the withholding table keeps the dependants only when the new
  // table accepts that number.
  const row = target.closest("[data-kind]");
  if (row?.dataset.kind === "income" && target.name === "type") {
    replaceIncomeType(row.dataset.id, target.value);
  } else if (!row && target.name === "irsTableId") {
    const proposal = selectedProposal();
    Object.assign(proposal, irsProfileForTable(target.value, proposal.irsDependents));
  } else {
    updateProposalField(target);
  }
  render();
});

form.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const proposal = selectedProposal();
  const row = button.closest("[data-kind]");
  let addedItemId = null;
  switch (button.dataset.action) {
    case "add-income": {
      const item = createIncomeItem("annualBonus");
      proposal.incomeItems.push(item);
      addedItemId = item.id;
      break;
    }
    case "add-deduction": {
      const item = createDeductionItem();
      proposal.deductionItems.push(item);
      addedItemId = item.id;
      break;
    }
    case "remove-income":
      proposal.incomeItems = proposal.incomeItems.filter((item) => item.id !== row.dataset.id);
      break;
    case "remove-deduction":
      proposal.deductionItems = proposal.deductionItems.filter((item) => item.id !== row.dataset.id);
      break;
    case "show-irs-table":
      // Only opens the details; nothing changes, so the editor is not re-rendered.
      openIrsTableDialog(irsTableDialog, proposal);
      return;
    default:
      return;
  }
  render();

  // A new item receives the focus so it can be filled in straight away.
  if (addedItemId !== null) {
    form.querySelector(`[data-id="${addedItemId}"]`)?.querySelector("input, select")?.focus();
  } else {
    form.querySelector(`[data-action="${FOCUS_AFTER_REMOVAL[button.dataset.action]}"]`)?.focus();
  }
});

function selectedProposal() {
  return state.proposals.find((proposal) => proposal.id === state.selectedProposalId);
}

// Text and number fields are typed into; every other control commits its value on change.
function isTypedField(target) {
  return target.tagName === "INPUT" && (target.type === "text" || target.type === "number");
}

// Updates either a proposal field or a nested income/deduction item from a delegated form event.
function updateProposalField(target) {
  const proposal = selectedProposal();
  const row = target.closest("[data-kind]");
  const value = readControlValue(target, proposal);

  if (!row) {
    proposal[target.name] = value;
    return;
  }

  const items = row.dataset.kind === "income" ? proposal.incomeItems : proposal.deductionItems;
  const item = items.find((entry) => entry.id === row.dataset.id);
  if (item) item[target.name] = value;
}

// Replaces type-specific defaults without breaking the existing row's DOM identity.
function replaceIncomeType(itemId, type) {
  const proposal = selectedProposal();
  const index = proposal.incomeItems.findIndex((item) => item.id === itemId);
  if (index === -1) return;
  const current = proposal.incomeItems[index];
  proposal.incomeItems[index] = { ...createIncomeItem(type), id: current.id, label: current.label };
}

// Writes the static text of the page as well, which only changes with the language.
function renderPage() {
  renderStaticText(document);
  render();
}

// Re-renders every region, including the editor's fields, from the same in-memory state.
function render() {
  refresh({ rebuildEditor: true });
}

// Refreshes every calculated value after typing, without rebuilding the editor's fields.
function renderResults() {
  refresh({ rebuildEditor: false });
}

function refresh({ rebuildEditor }) {
  const results = state.proposals.map((proposal) => calculateProposal(proposal));
  const selectedResult = results.find((result) => result.id === state.selectedProposalId);

  if (rebuildEditor) {
    renderPreservingFocus(form, () => renderInputCard(form, selectedProposal(), selectedResult));
  } else {
    updateItemTotals(form, selectedResult);
  }
  renderPreservingFocus(proposalTabs, () => renderProposalTabs(proposalTabs, results, state.selectedProposalId));
  renderSummaryResults(summaryResults, results);
  renderDetailedResults(detailedResults, results, detailPreferences);
  removeProposalButton.disabled = state.proposals.length === 1;
}

renderPage();

// Attach the language selector and the local file-import workflow after the initial interface has rendered.
initialiseLanguageSwitch({
  state,
  select: document.querySelector("#language-select"),
  renderPage,
});
initialiseSimulationImport({
  state,
  openButton: document.querySelector("#open-import"),
  fileInput: document.querySelector("#import-file"),
  dialog: document.querySelector("#import-dialog"),
  render,
});
