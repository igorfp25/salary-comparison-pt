import { calculateProposal } from "./calculator.js";
import { clampToLimit, getFieldLimit, SETTINGS_LIMITS } from "./domain/constraints.js";
import { cloneProposal, createDeductionItem, createIncomeItem, createProposal } from "./domain/proposal.js";
import { initialiseSimulationExport } from "./features/export-simulation.js";
import { initialiseSimulationImport } from "./features/import-simulation.js";
import { socialSecurityPt } from "./data/social-security-pt.js";
import { formatMessage } from "./i18n/format-message.js";
import { pt } from "./i18n/pt.js";
import { initialiseCollapsiblePanel } from "./ui/collapsible-panel.js";
import { formatPercent } from "./ui/format.js";
import { renderInputCard } from "./ui/input-card.js";
import { initialiseDetailedResultToggles, renderDetailedResults, renderSummaryResults } from "./ui/output-cards.js";
import { renderProposalSelect } from "./ui/proposal-select.js";

// Initialise the two comparison examples shown when the application first loads.
const currentProposal = { ...createProposal(pt.examples.current), baseSalary: 1500 };
const newProposal = { ...createProposal(pt.examples.newOffer), baseSalary: 2000 };

// The complete application state remains in memory and is never persisted automatically.
// The employee Social Security rate is statutory, so it is read from src/data rather than stored here.
const state = {
  // RNH is closed to new entrants, so most users should not have the cap applied by default.
  rnhEnabled: false,
  rnhLimit: 0.2,
  proposals: [currentProposal, newProposal],
  selectedProposalId: currentProposal.id,
};

// Presentation-only state: proposals whose detail lines the user has collapsed. Kept outside the
// simulation state so it is never exported, and so it survives the frequent result re-renders.
const collapsedDetailProposalIds = new Set();

const form = document.querySelector("#proposal-form");
const proposalSelect = document.querySelector("#proposal-select");
const summaryResults = document.querySelector("#summary-results");
const detailedResults = document.querySelector("#detailed-results");
const rnhToggle = document.querySelector("#rnh-enabled");
const rnhLimit = document.querySelector("#rnh-limit");
const ssRate = document.querySelector("#ss-rate");

initialiseDetailedResultToggles(detailedResults, collapsedDetailProposalIds);

initialiseCollapsiblePanel({
  panel: document.querySelector("#configuration-panel"),
  content: document.querySelector("#configuration-content"),
  toggle: document.querySelector("#toggle-configuration"),
  expandedLabel: pt.configuration.hide,
  collapsedLabel: pt.configuration.show,
});

// The export feature receives its copy and current state as dependencies.
const saveSimulationButton = document.querySelector("#open-export");
saveSimulationButton.textContent = pt.exportSimulation.button;
initialiseSimulationExport({
  state,
  openButton: saveSimulationButton,
  dialog: document.querySelector("#export-dialog"),
  copy: pt.exportSimulation,
});

document.querySelector("#add-proposal").addEventListener("click", () => {
  // Cloning preserves the current proposal's inputs while assigning independent identifiers.
  const proposal = cloneProposal(
    selectedProposal(),
    formatMessage(pt.proposal.defaultName, { number: state.proposals.length + 1 }),
  );
  state.proposals.push(proposal);
  state.selectedProposalId = proposal.id;
  render();
});

document.querySelector("#remove-proposal").addEventListener("click", () => {
  if (state.proposals.length === 1) return;
  state.proposals = state.proposals.filter((proposal) => proposal.id !== state.selectedProposalId);
  state.selectedProposalId = state.proposals[0].id;
  render();
});

proposalSelect.addEventListener("change", (event) => {
  state.selectedProposalId = event.target.value;
  renderForm();
});

form.addEventListener("input", (event) => {
  const target = event.target;
  if (!target.name) return;
  updateProposalField(target);
  renderResults();
  renderSelect();
});

form.addEventListener("change", (event) => {
  const target = event.target;
  if (target.type === "number") {
    // Typing is never interrupted; once the field is committed it shows the value actually used.
    target.value = readFieldValue(target);
    return;
  }
  if (target.tagName !== "SELECT") return;

  const row = target.closest("[data-kind]");
  if (!row) {
    // Top-level selects, including the meal-payment method, update the selected proposal directly.
    updateProposalField(target);
    renderForm();
    renderResults();
    return;
  }
  // Changing the income type resets its type-specific defaults but keeps its identity and label.
  if (row.dataset.kind === "income" && target.name === "type") {
    replaceIncomeType(row.dataset.id, target.value);
  } else {
    updateProposalField(target);
  }
  renderForm();
  renderResults();
});

form.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const proposal = selectedProposal();
  const row = button.closest("[data-kind]");
  switch (button.dataset.action) {
    case "add-income":
      proposal.incomeItems.push(createIncomeItem("annualBonus"));
      break;
    case "add-deduction":
      proposal.deductionItems.push(createDeductionItem());
      break;
    case "remove-income":
      proposal.incomeItems = proposal.incomeItems.filter((item) => item.id !== row.dataset.id);
      break;
    case "remove-deduction":
      proposal.deductionItems = proposal.deductionItems.filter((item) => item.id !== row.dataset.id);
      break;
    default:
      return;
  }
  renderForm();
  renderResults();
});

rnhToggle.addEventListener("change", () => {
  state.rnhEnabled = rnhToggle.checked;
  renderResults();
});

rnhLimit.addEventListener("input", () => {
  state.rnhLimit = clampToLimit(Number(rnhLimit.value) / 100, SETTINGS_LIMITS.rnhLimit);
  renderResults();
});

rnhLimit.addEventListener("change", () => {
  rnhLimit.value = toPercentInput(state.rnhLimit);
});

function selectedProposal() {
  return state.proposals.find((proposal) => proposal.id === state.selectedProposalId);
}

// Reads a form control's value; numbers are clamped to the shared domain limits so that every
// value in state is calculable and can be exported and imported again.
function readFieldValue(target) {
  if (target.type === "checkbox") return target.checked;
  if (target.type !== "number") return target.value;
  const kind = target.closest("[data-kind]")?.dataset.kind ?? "proposal";
  const limit = getFieldLimit(kind, target.name);
  return limit ? clampToLimit(target.value, limit) : Number(target.value);
}

// Converts a stored fraction into the percentage shown in the form, without floating-point noise.
function toPercentInput(rate) {
  return Math.round(rate * 10000) / 100;
}

// Updates either a proposal field or a nested income/deduction item from a delegated form event.
function updateProposalField(target) {
  const proposal = selectedProposal();
  const row = target.closest("[data-kind]");
  const value = readFieldValue(target);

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

// Keeps all UI regions derived from the same in-memory state.
function render() {
  renderSelect();
  renderForm();
  renderResults();
}

function renderSelect() {
  renderProposalSelect(proposalSelect, state.proposals, state.selectedProposalId);
}

function renderForm() {
  renderInputCard(form, selectedProposal());
  rnhToggle.checked = state.rnhEnabled;
  rnhLimit.value = toPercentInput(state.rnhLimit);
  ssRate.textContent = formatPercent(socialSecurityPt.employeeRate);
}

function renderResults() {
  const results = state.proposals.map((proposal) => calculateProposal(proposal, {
    rnhEnabled: state.rnhEnabled,
    rnhLimit: state.rnhLimit,
    socialSecurityRate: socialSecurityPt.employeeRate,
  }));
  renderSummaryResults(summaryResults, results);
  renderDetailedResults(detailedResults, results, collapsedDetailProposalIds);
}

render();

// Attach the local file-import workflow after the initial interface has rendered.
const loadSimulationButton = document.querySelector("#open-import");
loadSimulationButton.textContent = pt.importSimulation.button;
initialiseSimulationImport({
  state,
  openButton: loadSimulationButton,
  fileInput: document.querySelector("#import-file"),
  dialog: document.querySelector("#import-dialog"),
  copy: pt.importSimulation,
  render,
});
