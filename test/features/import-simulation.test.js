import assert from "node:assert/strict";
import test from "node:test";

import { createIncomeItem, createProposal } from "../../src/domain/proposal.js";
import { addProposals, replaceSimulation } from "../../src/features/import-simulation.js";

function currentState() {
  const proposal = createProposal("Current");
  return {
    rnhEnabled: true,
    rnhLimit: 0.2,
    socialSecurityRate: 0.11,
    proposals: [proposal],
    selectedProposalId: proposal.id,
  };
}

function importedSimulation() {
  const first = { ...createProposal("Imported A"), incomeItems: [createIncomeItem("annualBonus")] };
  const second = createProposal("Imported B");
  return {
    rnhEnabled: false,
    rnhLimit: 0.3,
    socialSecurityRate: 0.11,
    proposals: [first, second],
    selectedProposalId: second.id,
  };
}

test("replacing the simulation adopts the imported proposals, selection and assumptions", () => {
  const state = currentState();
  const imported = importedSimulation();

  replaceSimulation(state, imported);

  assert.equal(state.proposals, imported.proposals);
  assert.equal(state.selectedProposalId, imported.selectedProposalId);
  assert.equal(state.rnhEnabled, false);
  assert.equal(state.rnhLimit, 0.3);
});

test("adding proposals appends fresh copies, selects the first one and keeps current assumptions", () => {
  const state = currentState();
  const original = state.proposals[0];
  const imported = importedSimulation();

  addProposals(state, imported.proposals);

  assert.equal(state.proposals.length, 3);
  assert.equal(state.proposals[0], original);
  assert.deepEqual(state.proposals.slice(1).map((proposal) => proposal.name), ["Imported A", "Imported B"]);
  assert.equal(state.selectedProposalId, state.proposals[1].id);
  assert.equal(state.rnhEnabled, true);
  assert.equal(state.rnhLimit, 0.2);

  const importedIds = new Set(imported.proposals.flatMap((proposal) => [proposal.id, ...proposal.incomeItems.map((item) => item.id)]));
  const addedIds = state.proposals.slice(1).flatMap((proposal) => [proposal.id, ...proposal.incomeItems.map((item) => item.id)]);
  assert.ok(addedIds.every((id) => !importedIds.has(id)), "added proposals and items get new identifiers");
});

test("adding the same file twice does not create duplicate identifiers", () => {
  const state = currentState();
  const imported = importedSimulation();

  addProposals(state, imported.proposals);
  addProposals(state, imported.proposals);

  const ids = state.proposals.map((proposal) => proposal.id);
  assert.equal(new Set(ids).size, ids.length);
});
