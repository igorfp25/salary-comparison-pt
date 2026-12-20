// Shared identifiers keep import and export aligned on the same portable file contract.
export const SIMULATION_FILE_FORMAT = "salary-comparison-pt";
export const ENCRYPTED_SIMULATION_FILE_FORMAT = `${SIMULATION_FILE_FORMAT}-encrypted`;
// Version 2 stores the RNH cap in each proposal; version 1 stored one setting for the simulation.
export const SIMULATION_FILE_VERSION = 2;
export const PBKDF2_ITERATIONS = 600000;
