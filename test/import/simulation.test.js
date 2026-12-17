import assert from "node:assert/strict";
import test from "node:test";

import { createEncryptedSimulationExport, createSimulationExport } from "../../src/export/simulation.js";
import {
  inspectSimulationFile,
  readSimulationFile,
  SimulationFileError,
} from "../../src/import/simulation.js";
import {
  clampToLimit,
  DEDUCTION_ITEM_LIMITS,
  INCOME_ITEM_LIMITS,
  PROPOSAL_LIMITS,
} from "../../src/domain/constraints.js";
import { socialSecurityPt } from "../../src/data/social-security-pt.js";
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

function makeFileText() {
  const proposal = createProposal("Imported offer");
  const snapshot = createSimulationExport({
    rnhEnabled: true,
    rnhLimit: 0.2,
    socialSecurityRate: 0.11,
    proposals: [proposal],
    selectedProposalId: proposal.id,
  });
  return { proposal, fileText: JSON.stringify(snapshot) };
}

test("valid simulation export files can be inspected and read", async () => {
  const { proposal, fileText } = makeFileText();

  assert.deepEqual(inspectSimulationFile(fileText), { requiresPassword: false });
  const simulation = await readSimulationFile(fileText);
  assert.equal(simulation.selectedProposalId, proposal.id);
  assert.equal(simulation.proposals[0].name, "Imported offer");
  assert.equal(simulation.proposals[0].mealAllowancePaymentMethod, "card");
});

test("legacy proposals default to card meal allowance payment method", async () => {
  const { fileText } = makeFileText();
  const payload = JSON.parse(fileText);
  delete payload.simulation.proposals[0].mealAllowancePaymentMethod;

  const simulation = await readSimulationFile(JSON.stringify(payload));
  assert.equal(simulation.proposals[0].mealAllowancePaymentMethod, "card");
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

  const badVersion = structuredClone(base);
  badVersion.version += 1;
  await assert.rejects(readSimulationFile(JSON.stringify(badVersion)), { code: "unsupportedFile" });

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
    incomePaymentsTooMany: (proposal) => { proposal.incomeItems[0].payments = 25; },
    incomeAmountNegative: (proposal) => { proposal.incomeItems[0].amount = -1; },
    familyMembersZero: (proposal) => { proposal.incomeItems[0].familyMembers = 0; },
    deductionDependentsTooMany: (proposal) => { proposal.deductionItems[0].dependents = 21; },
    deductionAmountMissing: (proposal) => { delete proposal.deductionItems[0].amount; },
  };

  for (const [name, mutate] of Object.entries(mutations)) {
    const payload = makePayloadWithItems();
    mutate(payload.simulation.proposals[0]);
    await assertRejected(payload, "invalidData", name);
  }

  const badRnhLimit = makePayloadWithItems();
  badRnhLimit.simulation.rnhLimit = 1.5;
  await assertRejected(badRnhLimit, "invalidData", "rnhLimit above 100%");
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
  // The editor clamps raw input with the shared limits; extreme raw values must still round-trip.
  const extremes = ["", "-1", "1e15", "7.4"];

  for (const raw of extremes) {
    const payload = makePayloadWithItems();
    const proposal = payload.simulation.proposals[0];
    const clampAll = (target, limits) => {
      for (const [field, limit] of Object.entries(limits)) target[field] = clampToLimit(raw, limit);
    };
    clampAll(proposal, PROPOSAL_LIMITS);
    clampAll(proposal.incomeItems[0], INCOME_ITEM_LIMITS);
    clampAll(proposal.deductionItems[0], DEDUCTION_ITEM_LIMITS);

    await assert.doesNotReject(readSimulationFile(JSON.stringify(payload)), `raw input ${JSON.stringify(raw)}`);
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

test("plain exports carry the expected file contract", () => {
  const { fileText } = makeFileText();
  const payload = JSON.parse(fileText);

  assert.equal(payload.format, SIMULATION_FILE_FORMAT);
  assert.equal(payload.version, 1);
  assert.equal(typeof payload.exportedAt, "string");
});

test("exports always carry the statutory Social Security rate, which imports do not return", async () => {
  const proposal = createProposal("Offer");
  const snapshot = createSimulationExport({
    rnhEnabled: false,
    rnhLimit: 0.2,
    proposals: [proposal],
    selectedProposalId: proposal.id,
  });

  assert.equal(snapshot.simulation.socialSecurityRate, socialSecurityPt.employeeRate);
  const imported = await readSimulationFile(JSON.stringify(snapshot));
  assert.equal(Object.hasOwn(imported, "socialSecurityRate"), false);
  assert.equal(imported.rnhEnabled, false);
});
