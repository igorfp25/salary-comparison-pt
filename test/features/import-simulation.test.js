import assert from "node:assert/strict";
import test from "node:test";

import { createIncomeItem, createProposal } from "../../src/domain/proposal.js";
import { addProposals, replaceSimulation } from "../../src/features/import-simulation.js";

function currentState() {
  const proposal = { ...createProposal("Current"), rnhEnabled: true, rnhLimit: 0.2 };
  return {
    proposals: [proposal],
    selectedProposalId: proposal.id,
  };
}

function importedSimulation() {
  const first = { ...createProposal("Imported A"), incomeItems: [createIncomeItem("annualBonus")], rnhEnabled: false };
  const second = { ...createProposal("Imported B"), rnhEnabled: true, rnhLimit: 0.3 };
  return {
    proposals: [first, second],
    selectedProposalId: second.id,
  };
}

test("replacing the simulation adopts the imported proposals and selection", () => {
  const state = currentState();
  const imported = importedSimulation();

  replaceSimulation(state, imported);

  assert.equal(state.proposals, imported.proposals);
  assert.equal(state.selectedProposalId, imported.selectedProposalId);
  assert.deepEqual(Object.keys(state).sort(), ["proposals", "selectedProposalId"]);
});

test("adding proposals appends fresh copies and selects the first one", () => {
  const state = currentState();
  const original = state.proposals[0];
  const imported = importedSimulation();

  addProposals(state, imported.proposals);

  assert.equal(state.proposals.length, 3);
  assert.equal(state.proposals[0], original);
  assert.deepEqual(state.proposals.slice(1).map((proposal) => proposal.name), ["Imported A", "Imported B"]);
  assert.equal(state.selectedProposalId, state.proposals[1].id);

  const importedIds = new Set(imported.proposals.flatMap((proposal) => [proposal.id, ...proposal.incomeItems.map((item) => item.id)]));
  const addedIds = state.proposals.slice(1).flatMap((proposal) => [proposal.id, ...proposal.incomeItems.map((item) => item.id)]);
  assert.ok(addedIds.every((id) => !importedIds.has(id)), "added proposals and items get new identifiers");
});

test("added proposals keep their own RNH settings and leave existing proposals unchanged", () => {
  const state = currentState();

  addProposals(state, importedSimulation().proposals);

  assert.deepEqual(
    state.proposals.map(({ rnhEnabled, rnhLimit }) => [rnhEnabled, rnhLimit]),
    [[true, 0.2], [false, 0.2], [true, 0.3]],
  );
});

test("adding the same file twice does not create duplicate identifiers", () => {
  const state = currentState();
  const imported = importedSimulation();

  addProposals(state, imported.proposals);
  addProposals(state, imported.proposals);

  const ids = state.proposals.map((proposal) => proposal.id);
  assert.equal(new Set(ids).size, ids.length);
});
