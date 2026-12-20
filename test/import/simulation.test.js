import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { calculateProposal } from "../../src/calculator.js";
import { irsPt } from "../../src/data/irs-pt-brackets.js";
import { createEncryptedSimulationExport, createSimulationExport } from "../../src/export/simulation.js";
import {
  inspectSimulationFile,
  readSimulationFile,
  SimulationFileError,
} from "../../src/import/simulation.js";
import {
  clampToLimit,
  DEDUCTION_ITEM_LIMITS,
  getProposalLimits,
  INCOME_ITEM_LIMITS,
  PROPOSAL_LIMITS,
} from "../../src/domain/constraints.js";
import { createDeductionItem, createIncomeItem, createProposal } from "../../src/domain/proposal.js";
import {
  ENCRYPTED_SIMULATION_FILE_FORMAT,
  SIMULATION_FILE_FORMAT,
} from "../../src/simulation/file-format.js";

// Builds a valid export containing one proposal with one income and one deduction item.
function makePayloadWithItems() {
  const { fileText } = makeFileText();
  const payload = JSON.parse(fileText);
  payload.simulation.proposals[0].incomeItems = [createIncomeItem("carAllowance")];
  payload.simulation.proposals[0].deductionItems = [createDeductionItem()];
  return payload;
}

async function assertRejected(payload, code, message) {
  await assert.rejects(readSimulationFile(JSON.stringify(payload)), { code }, message);
}

// The proposal uses settings other than the defaults, so a value lost on the way cannot go unnoticed.
function makeFileText() {
  const proposal = { ...createProposal("Imported offer"), irsTableId: "II", irsDependents: 2, rnhEnabled: true, rnhLimit: 0.15 };
  const snapshot = createSimulationExport({
    proposals: [proposal],
    selectedProposalId: proposal.id,
  });
  return { proposal, fileText: JSON.stringify(snapshot) };
}

// Removes the withholding table and dependants, which version 2 proposals did not have.
function asVersion2Proposal(proposal) {
  const { irsTableId, irsDependents, ...legacyProposal } = proposal;
  return legacyProposal;
}

// Also removes the per-proposal RNH fields, which version 1 proposals did not have either.
function asVersion1Proposal(proposal) {
  const { rnhEnabled, rnhLimit, ...legacyProposal } = asVersion2Proposal(proposal);
  return legacyProposal;
}

// Builds a version 2 export as earlier versions of the app wrote it: RNH settings in each proposal,
// but no withholding table, because the app always used Tabela III without dependants.
function makeVersion2Payload() {
  const proposals = [createProposal("First"), { ...createProposal("Second"), rnhEnabled: true }].map(asVersion2Proposal);
  return {
    format: SIMULATION_FILE_FORMAT,
    version: 2,
    exportedAt: "2026-06-01T00:00:00.000Z",
    simulation: { proposals, selectedProposalId: proposals[0].id },
  };
}

// Builds a version 1 export as earlier versions of the app wrote it: one RNH setting for the whole
// simulation and the Social Security rate, with proposals that have no RNH fields of their own.
function makeVersion1Payload({ rnhEnabled = true, rnhLimit = 0.15 } = {}) {
  const proposals = [createProposal("First"), createProposal("Second")].map(asVersion1Proposal);
  return {
    format: SIMULATION_FILE_FORMAT,
    version: 1,
    exportedAt: "2026-01-01T00:00:00.000Z",
    simulation: {
      rnhEnabled,
      rnhLimit,
      socialSecurityRate: 0.11,
      proposals,
      selectedProposalId: proposals[1].id,
    },
  };
}

// Files saved by earlier releases, written by each release's own export code, so they cannot drift
// from what users actually have on disk the way the payloads built above could: version 1, from
// before per-proposal RNH (the encrypted file holds the same simulation), and version 2, from before
// selectable withholding tables.
function readFixture(name) {
  return readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
}
const FIXTURE_PASSWORD = "test-password";

test("version 1 files open with every proposal and item intact", async () => {
  const savedFile = JSON.parse(readFixture("simulation-v1.json"));
  const saved = savedFile.simulation;
  // The fixture must stay a genuine version 1 file: one shared RNH setting, none per proposal.
  assert.equal(savedFile.version, 1);
  assert.equal(saved.rnhEnabled, true);
  assert.ok(saved.proposals.every((proposal) => !Object.hasOwn(proposal, "rnhEnabled")));

  const expectedProposals = saved.proposals.map((proposal) => ({
    ...proposal,
    rnhEnabled: saved.rnhEnabled,
    rnhLimit: saved.rnhLimit,
    irsTableId: "III",
    irsDependents: 0,
  }));
  for (const [name, password] of [["simulation-v1.json", null], ["simulation-v1-encrypted.json", FIXTURE_PASSWORD]]) {
    const simulation = await readSimulationFile(readFixture(name), password);
    assert.deepEqual(simulation.proposals, expectedProposals, name);
    assert.equal(simulation.selectedProposalId, saved.selectedProposalId, name);
  }
});

test("version 2 files open intact, with Tabela III and the results they were saved with", async () => {
  const savedFile = JSON.parse(readFixture("simulation-v2.json"));
  // The fixture must stay a genuine version 2 file: RNH settings per proposal, no withholding table.
  assert.equal(savedFile.version, 2);
  assert.ok(savedFile.simulation.proposals.every((proposal) => Object.hasOwn(proposal, "rnhEnabled") && !Object.hasOwn(proposal, "irsTableId")));

  const simulation = await readSimulationFile(readFixture("simulation-v2.json"));

  assert.deepEqual(
    simulation.proposals,
    savedFile.simulation.proposals.map((proposal) => ({ ...proposal, irsTableId: "III", irsDependents: 0 })),
  );
  assert.equal(simulation.selectedProposalId, savedFile.simulation.selectedProposalId);
  // The results the release that saved the file showed for it.
  assert.deepEqual(
    simulation.proposals.map(calculateProposal).map(({ irsRate, annualTaxes, annualNet }) => ({ irsRate, annualTaxes, annualNet })),
    [
      { irsRate: 0.1968, annualTaxes: -14364.37, annualNet: 51934.76 },
      { irsRate: 0.087, annualTaxes: -2436, annualNet: 24420 },
    ],
  );
});

test("version 1 and 2 files get Tabela III without dependants, which those versions always used", async () => {
  for (const payload of [makeVersion1Payload(), makeVersion2Payload()]) {
    const simulation = await readSimulationFile(JSON.stringify(payload));
    assert.deepEqual(
      simulation.proposals.map(({ irsTableId, irsDependents }) => ({ irsTableId, irsDependents })),
      [{ irsTableId: "III", irsDependents: 0 }, { irsTableId: "III", irsDependents: 0 }],
      `version ${payload.version}`,
    );
  }

  // Version 2 never wrote a table, so one found in such a file does not change the results either.
  const tampered = makeVersion2Payload();
  Object.assign(tampered.simulation.proposals[0], { irsTableId: "I", irsDependents: 3 });
  const simulation = await readSimulationFile(JSON.stringify(tampered));
  assert.equal(simulation.proposals[0].irsTableId, "III");
  assert.equal(simulation.proposals[0].irsDependents, 0);
});

test("version 2 files keep each proposal's own RNH setting", async () => {
  const simulation = await readSimulationFile(JSON.stringify(makeVersion2Payload()));

  assert.deepEqual(simulation.proposals.map((proposal) => proposal.rnhEnabled), [false, true]);
});

test("a saved simulation keeps proposals with and without RNH apart", async () => {
  const withRnh = { ...createProposal("With RNH"), rnhEnabled: true, rnhLimit: 0.2 };
  const withoutRnh = { ...createProposal("Without RNH"), rnhEnabled: false, rnhLimit: 0.2 };
  const fileText = JSON.stringify(createSimulationExport({ proposals: [withRnh, withoutRnh], selectedProposalId: withoutRnh.id }));

  const simulation = await readSimulationFile(fileText);

  assert.deepEqual(
    simulation.proposals.map(({ name, rnhEnabled }) => [name, rnhEnabled]),
    [["With RNH", true], ["Without RNH", false]],
  );
});

test("valid simulation export files can be inspected and read", async () => {
  const { proposal, fileText } = makeFileText();

  assert.deepEqual(inspectSimulationFile(fileText), { requiresPassword: false });
  const simulation = await readSimulationFile(fileText);
  assert.equal(simulation.selectedProposalId, proposal.id);
  assert.equal(simulation.proposals[0].name, "Imported offer");
  assert.equal(simulation.proposals[0].mealAllowancePaymentMethod, "card");
});

test("each proposal's own withholding table, dependants and RNH settings are imported", async () => {
  const { fileText } = makeFileText();
  const simulation = await readSimulationFile(fileText);

  assert.equal(simulation.proposals[0].irsTableId, "II");
  assert.equal(simulation.proposals[0].irsDependents, 2);
  assert.equal(simulation.proposals[0].rnhEnabled, true);
  assert.equal(simulation.proposals[0].rnhLimit, 0.15);
});

test("a saved simulation keeps each proposal's withholding table and dependants apart", async () => {
  const proposals = [
    { ...createProposal("Single"), irsTableId: "I", irsDependents: 0 },
    { ...createProposal("Married"), irsTableId: "III", irsDependents: 3 },
    { ...createProposal("Disability"), irsTableId: "IV", irsDependents: 0 },
  ];
  const fileText = JSON.stringify(createSimulationExport({ proposals, selectedProposalId: proposals[1].id }));

  const simulation = await readSimulationFile(fileText);

  assert.deepEqual(
    simulation.proposals.map(({ irsTableId, irsDependents }) => [irsTableId, irsDependents]),
    [["I", 0], ["III", 3], ["IV", 0]],
  );
});

test("legacy proposals default to card meal allowance payment method", async () => {
  const { fileText } = makeFileText();
  const payload = JSON.parse(fileText);
  delete payload.simulation.proposals[0].mealAllowancePaymentMethod;

  const simulation = await readSimulationFile(JSON.stringify(payload));
  assert.equal(simulation.proposals[0].mealAllowancePaymentMethod, "card");
});

test("version 1 files apply their shared RNH setting to every proposal", async () => {
  const payload = makeVersion1Payload({ rnhEnabled: true, rnhLimit: 0.15 });

  const simulation = await readSimulationFile(JSON.stringify(payload));

  assert.equal(simulation.proposals.length, 2);
  for (const proposal of simulation.proposals) {
    assert.equal(proposal.rnhEnabled, true);
    assert.equal(proposal.rnhLimit, 0.15);
  }
  assert.equal(simulation.selectedProposalId, payload.simulation.selectedProposalId);
  assert.deepEqual(Object.keys(simulation).sort(), ["proposals", "selectedProposalId"]);
});

test("version 1 files keep RNH off when their shared setting was off", async () => {
  const simulation = await readSimulationFile(JSON.stringify(makeVersion1Payload({ rnhEnabled: false, rnhLimit: 0.2 })));

  assert.deepEqual(simulation.proposals.map((proposal) => proposal.rnhEnabled), [false, false]);
});

test("version 1 files must carry valid shared settings", async () => {
  const mutations = {
    rnhLimitAboveOne: (simulation) => { simulation.rnhLimit = 1.5; },
    rnhLimitMissing: (simulation) => { delete simulation.rnhLimit; },
    rnhEnabledNotBoolean: (simulation) => { simulation.rnhEnabled = "yes"; },
    socialSecurityRateMissing: (simulation) => { delete simulation.socialSecurityRate; },
    socialSecurityRateAboveOne: (simulation) => { simulation.socialSecurityRate = 2; },
    proposalsNotAnArray: (simulation) => { simulation.proposals = {}; },
    proposalNotAnObject: (simulation) => { simulation.proposals.push(null); },
  };

  for (const [name, mutate] of Object.entries(mutations)) {
    const payload = makeVersion1Payload();
    mutate(payload.simulation);
    await assertRejected(payload, "invalidData", name);
  }
});

test("encrypted version 1 files are upgraded after decryption", async () => {
  const encrypted = await createEncryptedSimulationExport(makeVersion1Payload({ rnhEnabled: true, rnhLimit: 0.2 }), "test-password");
  // Earlier versions of the app also wrote version 1 on the encrypted envelope.
  encrypted.version = 1;

  const simulation = await readSimulationFile(JSON.stringify(encrypted), "test-password");

  assert.deepEqual(simulation.proposals.map((proposal) => proposal.rnhEnabled), [true, true]);
  assert.deepEqual(simulation.proposals.map((proposal) => proposal.irsTableId), ["III", "III"]);
});

test("encrypted files are recognized and password requirements are validated", async () => {
  const encrypted = {
    format: ENCRYPTED_SIMULATION_FILE_FORMAT,
    encryption: {},
  };

  assert.deepEqual(inspectSimulationFile(JSON.stringify(encrypted)), { requiresPassword: true });
  await assert.rejects(
    readSimulationFile(JSON.stringify(encrypted)),
    (error) => error instanceof SimulationFileError && error.code === "passwordRequired",
  );
});

test("encrypted simulation exports round-trip and reject an incorrect password", async () => {
  const { fileText } = makeFileText();
  const snapshot = JSON.parse(fileText);
  const encrypted = await createEncryptedSimulationExport(snapshot, "test-password");
  const encryptedText = JSON.stringify(encrypted);

  assert.equal(inspectSimulationFile(encryptedText).requiresPassword, true);
  const imported = await readSimulationFile(encryptedText, "test-password");
  assert.equal(imported.proposals[0].name, "Imported offer");
  await assert.rejects(
    readSimulationFile(encryptedText, "incorrect-password"),
    { code: "invalidPasswordOrFile" },
  );
});

test("malformed JSON, unsupported versions, invalid values and duplicate IDs are rejected", async () => {
  const { fileText, proposal } = makeFileText();
  const base = JSON.parse(fileText);

  assert.throws(() => inspectSimulationFile("{"), { code: "invalidJson" });
  assert.throws(() => inspectSimulationFile(JSON.stringify({ format: "unknown" })), { code: "unsupportedFile" });

  for (const version of [base.version + 1, 0, String(base.version), undefined]) {
    const badVersion = structuredClone(base);
    badVersion.version = version;
    await assert.rejects(readSimulationFile(JSON.stringify(badVersion)), { code: "unsupportedFile" }, `version ${version}`);
  }

  const badAmount = structuredClone(base);
  badAmount.simulation.proposals[0].baseSalary = -1;
  await assert.rejects(readSimulationFile(JSON.stringify(badAmount)), { code: "invalidData" });

  const duplicateIds = structuredClone(base);
  duplicateIds.simulation.proposals.push({ ...proposal });
  await assert.rejects(readSimulationFile(JSON.stringify(duplicateIds)), { code: "invalidData" });
});

test("selected proposal must be present in the imported proposal list", async () => {
  const { fileText } = makeFileText();
  const payload = JSON.parse(fileText);
  payload.simulation.selectedProposalId = "missing-proposal";

  await assert.rejects(readSimulationFile(JSON.stringify(payload)), { code: "invalidData" });
});

test("proposals with income and deduction items are imported with their identifiers", async () => {
  const { fileText } = makeFileText();
  const payload = JSON.parse(fileText);
  const income = createIncomeItem("carAllowance");
  const deduction = createDeductionItem();
  payload.simulation.proposals[0].incomeItems = [income];
  payload.simulation.proposals[0].deductionItems = [deduction];

  const simulation = await readSimulationFile(JSON.stringify(payload));
  assert.equal(simulation.proposals[0].incomeItems[0].id, income.id);
  assert.equal(simulation.proposals[0].deductionItems[0].id, deduction.id);
});

test("identifiers that are not UUIDs are rejected so they cannot inject markup", async () => {
  const injectedId = "\"><img src=x onerror=alert(1)>";
  const { fileText } = makeFileText();
  const base = JSON.parse(fileText);
  base.simulation.proposals[0].incomeItems = [createIncomeItem("carAllowance")];
  base.simulation.proposals[0].deductionItems = [createDeductionItem()];

  const mutations = {
    proposal: (payload) => {
      payload.simulation.proposals[0].id = injectedId;
      payload.simulation.selectedProposalId = injectedId;
    },
    incomeItem: (payload) => { payload.simulation.proposals[0].incomeItems[0].id = injectedId; },
    deductionItem: (payload) => { payload.simulation.proposals[0].deductionItems[0].id = injectedId; },
    emptyProposalId: (payload) => {
      payload.simulation.proposals[0].id = "";
      payload.simulation.selectedProposalId = "";
    },
  };

  for (const [name, mutate] of Object.entries(mutations)) {
    const payload = structuredClone(base);
    mutate(payload);
    await assert.rejects(
      readSimulationFile(JSON.stringify(payload)),
      { code: "invalidData" },
      `${name} identifier should be rejected`,
    );
  }
});

test("values outside the shared input limits are rejected", async () => {
  const mutations = {
    salaryMonthsZero: (proposal) => { proposal.salaryMonths = 0; },
    salaryMonthsFraction: (proposal) => { proposal.salaryMonths = 12.5; },
    baseSalaryTooLarge: (proposal) => { proposal.baseSalary = PROPOSAL_LIMITS.baseSalary.max + 1; },
    mealMonthsTooMany: (proposal) => { proposal.mealAllowanceMonths = 13; },
    rnhLimitAboveOne: (proposal) => { proposal.rnhLimit = 1.5; },
    rnhLimitMissing: (proposal) => { delete proposal.rnhLimit; },
    rnhEnabledMissing: (proposal) => { delete proposal.rnhEnabled; },
    rnhEnabledNotBoolean: (proposal) => { proposal.rnhEnabled = 1; },
    incomePaymentsTooMany: (proposal) => { proposal.incomeItems[0].payments = 25; },
    incomeAmountNegative: (proposal) => { proposal.incomeItems[0].amount = -1; },
    familyMembersZero: (proposal) => { proposal.incomeItems[0].familyMembers = 0; },
    deductionDependentsTooMany: (proposal) => { proposal.deductionItems[0].dependents = 21; },
    deductionAmountMissing: (proposal) => { delete proposal.deductionItems[0].amount; },
    irsTableIdUnknown: (proposal) => { proposal.irsTableId = "XIV"; },
    irsTableIdLowercase: (proposal) => { proposal.irsTableId = "ii"; },
    irsTableIdMissing: (proposal) => { delete proposal.irsTableId; },
    irsTableIdNotString: (proposal) => { proposal.irsTableId = 2; },
    irsDependentsMissing: (proposal) => { delete proposal.irsDependents; },
    irsDependentsNotNumber: (proposal) => { proposal.irsDependents = "2"; },
    irsDependentsFraction: (proposal) => { proposal.irsDependents = 1.5; },
    irsDependentsTooMany: (proposal) => { proposal.irsDependents = PROPOSAL_LIMITS.irsDependents.max + 1; },
    // Combinations the editor cannot produce: tables "com um ou mais dependentes" without any, and
    // the table "sem dependentes" with some.
    irsDependentsBelowTableMinimum: (proposal) => { Object.assign(proposal, { irsTableId: "II", irsDependents: 0 }); },
    irsDependentsAboveTableMaximum: (proposal) => { Object.assign(proposal, { irsTableId: "IV", irsDependents: 1 }); },
  };

  for (const [name, mutate] of Object.entries(mutations)) {
    const payload = makePayloadWithItems();
    mutate(payload.simulation.proposals[0]);
    await assertRejected(payload, "invalidData", name);
  }
});

test("unknown income types and calculation modes are rejected", async () => {
  const badType = makePayloadWithItems();
  badType.simulation.proposals[0].incomeItems[0].type = "stockOptions";
  await assertRejected(badType, "invalidData", "income type");

  const badIncomeMode = makePayloadWithItems();
  badIncomeMode.simulation.proposals[0].incomeItems[0].calculationMode = "healthInsuranceFamily";
  await assertRejected(badIncomeMode, "invalidData", "income calculation mode");

  const badDeductionMode = makePayloadWithItems();
  badDeductionMode.simulation.proposals[0].deductionItems[0].calculationMode = "familyMember";
  await assertRejected(badDeductionMode, "invalidData", "deduction calculation mode");
});

test("any value the editor can produce is accepted on import", async () => {
  // The editor clamps raw input with the shared limits, narrowed to the dependants the proposal's
  // withholding table accepts; extreme raw values must still round-trip with every table.
  const extremes = ["", "-1", "1e15", "7.4"];

  for (const { id: irsTableId } of irsPt.tables) {
    for (const raw of extremes) {
      const payload = makePayloadWithItems();
      const proposal = Object.assign(payload.simulation.proposals[0], { irsTableId });
      const clampAll = (target, limits) => {
        for (const [field, limit] of Object.entries(limits)) target[field] = clampToLimit(raw, limit);
      };
      clampAll(proposal, getProposalLimits(proposal));
      clampAll(proposal.incomeItems[0], INCOME_ITEM_LIMITS);
      clampAll(proposal.deductionItems[0], DEDUCTION_ITEM_LIMITS);

      await assert.doesNotReject(readSimulationFile(JSON.stringify(payload)), `table ${irsTableId}, raw input ${JSON.stringify(raw)}`);
    }
  }
});

test("tampered encryption metadata or ciphertext is rejected", async () => {
  const { fileText } = makeFileText();
  const encrypted = await createEncryptedSimulationExport(JSON.parse(fileText), "test-password");

  const wrongIterations = structuredClone(encrypted);
  wrongIterations.encryption.iterations = 10_000_000;
  await assert.rejects(readSimulationFile(JSON.stringify(wrongIterations), "test-password"), { code: "invalidData" });

  const wrongAlgorithm = structuredClone(encrypted);
  wrongAlgorithm.encryption.algorithm = "AES-CBC";
  await assert.rejects(readSimulationFile(JSON.stringify(wrongAlgorithm), "test-password"), { code: "invalidData" });

  const shortSalt = structuredClone(encrypted);
  shortSalt.encryption.salt = btoa("short");
  await assert.rejects(readSimulationFile(JSON.stringify(shortSalt), "test-password"), { code: "invalidData" });

  const emptyCiphertext = structuredClone(encrypted);
  emptyCiphertext.ciphertext = "";
  await assert.rejects(readSimulationFile(JSON.stringify(emptyCiphertext), "test-password"), { code: "invalidData" });

  // Flipping one ciphertext byte must fail AES-GCM authentication.
  const flipped = structuredClone(encrypted);
  const bytes = Uint8Array.from(atob(flipped.ciphertext), (character) => character.charCodeAt(0));
  bytes[0] ^= 0xff;
  flipped.ciphertext = btoa(String.fromCharCode(...bytes));
  await assert.rejects(readSimulationFile(JSON.stringify(flipped), "test-password"), { code: "invalidPasswordOrFile" });
});

test("plain exports carry the version 3 file contract, with the tax settings inside each proposal", () => {
  const { fileText } = makeFileText();
  const payload = JSON.parse(fileText);

  assert.equal(payload.format, SIMULATION_FILE_FORMAT);
  assert.equal(payload.version, 3);
  assert.equal(typeof payload.exportedAt, "string");
  assert.deepEqual(Object.keys(payload.simulation).sort(), ["proposals", "selectedProposalId"]);
  assert.equal(payload.simulation.proposals[0].irsTableId, "II");
  assert.equal(payload.simulation.proposals[0].irsDependents, 2);
  assert.equal(payload.simulation.proposals[0].rnhEnabled, true);
  assert.equal(payload.simulation.proposals[0].rnhLimit, 0.15);
});

test("the statutory Social Security rate is neither exported nor taken from imported files", async () => {
  const { fileText } = makeFileText();
  const payload = JSON.parse(fileText);
  assert.equal(Object.hasOwn(payload.simulation, "socialSecurityRate"), false);

  // A current file that carries the field anyway imports without it.
  payload.simulation.socialSecurityRate = 0.5;
  const imported = await readSimulationFile(JSON.stringify(payload));
  assert.equal(Object.hasOwn(imported, "socialSecurityRate"), false);

  const legacy = await readSimulationFile(JSON.stringify(makeVersion1Payload()));
  assert.equal(Object.hasOwn(legacy, "socialSecurityRate"), false);
});
