import { findIrsTable } from "../data/irs-pt-brackets.js";
import {
  DEDUCTION_ITEM_LIMITS,
  getProposalLimits,
  INCOME_ITEM_LIMITS,
  isWithinLimit,
} from "../domain/constraints.js";
import { INCOME_TYPES, MEAL_ALLOWANCE_PAYMENT_METHODS } from "../domain/proposal.js";
import {
  base64ToBytes,
  deriveSimulationKey,
  IV_LENGTH,
  MIN_CIPHERTEXT_LENGTH,
  SALT_LENGTH,
} from "../simulation/crypto.js";
import {
  ENCRYPTED_SIMULATION_FILE_FORMAT,
  PBKDF2_ITERATIONS,
  SIMULATION_FILE_FORMAT,
  SIMULATION_FILE_VERSION,
} from "../simulation/file-format.js";

const MAX_PROPOSALS = 1000;
const MAX_ITEMS_PER_PROPOSAL = 100;
// Identifiers are always created with crypto.randomUUID(). Accepting only that shape keeps
// untrusted files from smuggling markup into DOM attributes that are keyed by these IDs.
const IDENTIFIER_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INCOME_CALCULATION_MODES = new Set([
  "fixed",
  "baseSalaryPercentage",
  "monthlyBaseSalaryPercentage",
  "familyMember",
]);
const DEDUCTION_CALCULATION_MODES = new Set([
  "fixed",
  "baseSalaryPercentage",
  "healthInsuranceFamily",
]);
// Version 1 files stored one RNH setting for the whole simulation, plus the Social Security rate.
const SHARED_RNH_FILE_VERSION = 1;
const LEGACY_SOCIAL_SECURITY_RATE_LIMIT = Object.freeze({ min: 0, max: 1 });
// Version 2 files had no withholding table of their own: the app always calculated them with
// Tabela III ("Casado, único titular") and no dependants, so they keep that profile and open with
// the results they were saved with.
const FIXED_IRS_TABLE_FILE_VERSION = 2;
const FIXED_IRS_PROFILE = Object.freeze({ irsTableId: "III", irsDependents: 0 });

// Carries translation keys instead of UI text so file validation stays locale-independent.
export class SimulationFileError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

/**
 * Inspects the format before asking for a password or presenting import actions.
 *
 * @param {string} fileText - Raw file contents.
 * @returns {{ requiresPassword: boolean }} Whether the file is encrypted.
 * @throws {SimulationFileError} When the file is not JSON or not a supported format.
 */
export function inspectSimulationFile(fileText) {
  const payload = parseJson(fileText);
  if (payload.format === SIMULATION_FILE_FORMAT) return { requiresPassword: false };
  if (payload.format === ENCRYPTED_SIMULATION_FILE_FORMAT) return { requiresPassword: true };
  throw new SimulationFileError("unsupportedFile");
}

/**
 * Decrypts when necessary, then validates and returns only fields used by the current application.
 * Older files are upgraded first: version 1 files apply their shared RNH setting to every proposal,
 * and version 1 and 2 files get the withholding table those versions always used (Tabela III,
 * without dependants).
 *
 * @param {string} fileText - Raw file contents.
 * @param {string | null} [password] - Password for encrypted files.
 * @returns {Promise<{ proposals: object[], selectedProposalId: string }>} The validated simulation.
 * @throws {SimulationFileError} When the file cannot be decrypted or fails validation.
 */
export async function readSimulationFile(fileText, password = null) {
  const payload = parseJson(fileText);
  const simulationExport = payload.format === ENCRYPTED_SIMULATION_FILE_FORMAT
    ? await decryptSimulationExport(payload, password)
    : payload;

  return validateSimulationExport(simulationExport);
}

function parseJson(fileText) {
  try {
    const payload = JSON.parse(fileText);
    if (!isRecord(payload)) throw new SimulationFileError("invalidData");
    return payload;
  } catch (error) {
    if (error instanceof SimulationFileError) throw error;
    throw new SimulationFileError("invalidJson");
  }
}

// Uses the same local AES-GCM and PBKDF2 settings as export; credentials never leave memory.
async function decryptSimulationExport(payload, password) {
  if (typeof password !== "string" || password.length === 0) {
    throw new SimulationFileError("passwordRequired");
  }
  if (!crypto.subtle || !isValidEncryptionMetadata(payload.encryption)) {
    throw new SimulationFileError("invalidData");
  }

  try {
    const salt = decodeBase64Field(payload.encryption.salt);
    const iv = decodeBase64Field(payload.encryption.iv);
    const ciphertext = decodeBase64Field(payload.ciphertext);
    if (salt.length !== SALT_LENGTH || iv.length !== IV_LENGTH || ciphertext.length < MIN_CIPHERTEXT_LENGTH) {
      throw new SimulationFileError("invalidData");
    }
    const key = await deriveSimulationKey(password, salt, "decrypt");
    const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
    return parseJson(new TextDecoder().decode(plaintext));
  } catch (error) {
    if (error instanceof SimulationFileError) throw error;
    throw new SimulationFileError("invalidPasswordOrFile");
  }
}

function validateSimulationExport(simulationExport) {
  if (simulationExport.format !== SIMULATION_FILE_FORMAT || !isRecord(simulationExport.simulation)) {
    throw new SimulationFileError("unsupportedFile");
  }
  // Each upgrade turns one version into the next, so files of every supported version reach the
  // current one; other versions pass through unchanged and are rejected below.
  const currentExport = upgradeFixedIrsTableExport(upgradeSharedRnhExport(simulationExport));
  if (currentExport.version !== SIMULATION_FILE_VERSION) {
    throw new SimulationFileError("unsupportedFile");
  }

  const simulation = currentExport.simulation;
  const proposals = validateArray(simulation.proposals, validateProposal);
  if (proposals.length === 0 || proposals.length > MAX_PROPOSALS) {
    throw new SimulationFileError("invalidData");
  }
  validateUniqueIds(proposals);

  const selectedProposalId = validateIdentifier(simulation.selectedProposalId);
  if (!proposals.some((proposal) => proposal.id === selectedProposalId)) {
    throw new SimulationFileError("invalidData");
  }

  return { proposals, selectedProposalId };
}

// Upgrades a version 1 export to version 2: its single RNH setting applied to every proposal, so
// that setting is copied into each proposal. The result is then validated exactly like a current
// export, so the copied values must pass the same checks. Other versions are returned unchanged.
function upgradeSharedRnhExport(simulationExport) {
  if (simulationExport.version !== SHARED_RNH_FILE_VERSION) return simulationExport;

  const { rnhEnabled, rnhLimit, socialSecurityRate, proposals, selectedProposalId } = simulationExport.simulation;
  // The Social Security rate is part of the version 1 contract and must be valid, but the app
  // always applies the statutory rate, so it is dropped here.
  if (!isWithinLimit(socialSecurityRate, LEGACY_SOCIAL_SECURITY_RATE_LIMIT) || !Array.isArray(proposals)) {
    throw new SimulationFileError("invalidData");
  }

  return {
    ...simulationExport,
    version: FIXED_IRS_TABLE_FILE_VERSION,
    simulation: {
      proposals: mapProposalRecords(proposals, (proposal) => ({ ...proposal, rnhEnabled, rnhLimit })),
      selectedProposalId,
    },
  };
}

// Upgrades a version 2 export to version 3 by giving every proposal the withholding table and
// dependants that version 2 always calculated with. Other versions are returned unchanged.
function upgradeFixedIrsTableExport(simulationExport) {
  if (simulationExport.version !== FIXED_IRS_TABLE_FILE_VERSION) return simulationExport;

  const { proposals } = simulationExport.simulation;
  return {
    ...simulationExport,
    version: SIMULATION_FILE_VERSION,
    simulation: {
      ...simulationExport.simulation,
      // A proposals value that is not an array is kept as it is, for the validator to reject.
      proposals: Array.isArray(proposals)
        ? mapProposalRecords(proposals, (proposal) => ({ ...proposal, ...FIXED_IRS_PROFILE }))
        : proposals,
    },
  };
}

// Applies an upgrade to every proposal object; entries that are not objects are kept as they are,
// for the proposal validator to reject.
function mapProposalRecords(proposals, upgrade) {
  return proposals.map((proposal) => (isRecord(proposal) ? upgrade(proposal) : proposal));
}

function validateProposal(proposal) {
  if (!isRecord(proposal)) throw new SimulationFileError("invalidData");
  if (
    !Array.isArray(proposal.incomeItems)
    || !Array.isArray(proposal.deductionItems)
    || proposal.incomeItems.length > MAX_ITEMS_PER_PROPOSAL
    || proposal.deductionItems.length > MAX_ITEMS_PER_PROPOSAL
  ) {
    throw new SimulationFileError("invalidData");
  }
  const incomeItems = validateArray(proposal.incomeItems, validateIncomeItem);
  const deductionItems = validateArray(proposal.deductionItems, validateDeductionItem);
  validateUniqueIds(incomeItems);
  validateUniqueIds(deductionItems);
  // The withholding table decides how many dependants the proposal may have, so it is checked first.
  const irsTableId = validateIrsTableId(proposal.irsTableId);

  return {
    id: validateIdentifier(proposal.id),
    name: validateText(proposal.name),
    ...validateNumericFields(proposal, getProposalLimits({ irsTableId })),
    mealAllowancePaymentMethod: validateMealAllowancePaymentMethod(proposal.mealAllowancePaymentMethod),
    irsTableId,
    rnhEnabled: validateBoolean(proposal.rnhEnabled),
    incomeItems,
    deductionItems,
  };
}

function validateIncomeItem(item) {
  if (!isRecord(item) || !INCOME_TYPES.includes(item.type) || !INCOME_CALCULATION_MODES.has(item.calculationMode)) {
    throw new SimulationFileError("invalidData");
  }
  return {
    id: validateIdentifier(item.id),
    type: item.type,
    label: validateText(item.label),
    calculationMode: item.calculationMode,
    ...validateNumericFields(item, INCOME_ITEM_LIMITS),
    subjectToIrs: validateBoolean(item.subjectToIrs),
    subjectToSs: validateBoolean(item.subjectToSs),
  };
}

function validateDeductionItem(item) {
  if (!isRecord(item) || !DEDUCTION_CALCULATION_MODES.has(item.calculationMode)) {
    throw new SimulationFileError("invalidData");
  }
  return {
    id: validateIdentifier(item.id),
    label: validateText(item.label),
    calculationMode: item.calculationMode,
    ...validateNumericFields(item, DEDUCTION_ITEM_LIMITS),
  };
}

// Applies the same limits the editor enforces, so only values the UI could have produced are accepted.
function validateNumericFields(source, limits) {
  return Object.fromEntries(Object.entries(limits).map(([field, limit]) => {
    if (!isWithinLimit(source[field], limit)) throw new SimulationFileError("invalidData");
    return [field, source[field]];
  }));
}

function validateMealAllowancePaymentMethod(value) {
  // Older exports do not have a payment-method field and default to the first supported method.
  if (value === undefined) return MEAL_ALLOWANCE_PAYMENT_METHODS[0];
  if (!MEAL_ALLOWANCE_PAYMENT_METHODS.includes(value)) throw new SimulationFileError("invalidData");
  return value;
}

// Only tables in the app's data are accepted, so a file can never select a table the app cannot
// calculate or show.
function validateIrsTableId(value) {
  if (findIrsTable(value) === undefined) throw new SimulationFileError("invalidData");
  return value;
}

function isValidEncryptionMetadata(metadata) {
  return isRecord(metadata)
    && metadata.algorithm === "AES-GCM"
    && metadata.kdf === "PBKDF2"
    && metadata.hash === "SHA-256"
    && metadata.iterations === PBKDF2_ITERATIONS
    && typeof metadata.salt === "string"
    && typeof metadata.iv === "string";
}

function decodeBase64Field(value) {
  if (typeof value !== "string" || value.length === 0) throw new SimulationFileError("invalidData");
  return base64ToBytes(value);
}

function validateArray(value, validator) {
  if (!Array.isArray(value)) throw new SimulationFileError("invalidData");
  return value.map(validator);
}

function validateUniqueIds(items) {
  if (new Set(items.map((item) => item.id)).size !== items.length) {
    throw new SimulationFileError("invalidData");
  }
}

function validateIdentifier(value) {
  if (typeof value !== "string" || !IDENTIFIER_PATTERN.test(value)) throw new SimulationFileError("invalidData");
  return value;
}

function validateText(value) {
  if (typeof value !== "string") throw new SimulationFileError("invalidData");
  return value;
}

function validateBoolean(value) {
  if (typeof value !== "boolean") throw new SimulationFileError("invalidData");
  return value;
}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
