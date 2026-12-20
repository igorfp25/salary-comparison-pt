// Shared identifiers keep import and export aligned on the same portable file contract.
export const SIMULATION_FILE_FORMAT = "salary-comparison-pt";
export const ENCRYPTED_SIMULATION_FILE_FORMAT = `${SIMULATION_FILE_FORMAT}-encrypted`;
// Version 3 adds each proposal's IRS withholding table and number of dependants. Version 2 stored
// the RNH cap in each proposal; version 1 stored one RNH setting for the whole simulation.
export const SIMULATION_FILE_VERSION = 3;
export const PBKDF2_ITERATIONS = 600000;
