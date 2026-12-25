import { en } from "./en.js";
import { pt } from "./pt.js";

/**
 * The messages of every language the interface offers, in display order. To add a language, create
 * its module with the structure of pt.js and list it here.
 *
 * @type {ReadonlyArray<typeof pt>}
 */
export const LANGUAGES = Object.freeze([pt, en]);

// The app is about employment in Portugal, so it opens in Portuguese. The choice of another
// language lives only in memory, like the rest of the state, and ends when the page is reloaded.
let activeMessages = pt;

/**
 * Returns the UI copy of the active language. Call it whenever text is rendered instead of keeping
 * the result, because the user can change the language at any time.
 *
 * @returns {typeof pt} The messages, grouped by feature.
 */
export function getMessages() {
  return activeMessages;
}

/**
 * Changes the active language. Text already on the page stays as it is until it is rendered again.
 *
 * @param {string} code - The code of one of the LANGUAGES.
 * @throws {RangeError} When the interface is not available in that language.
 */
export function setLanguage(code) {
  const messages = LANGUAGES.find(({ language }) => language.code === code);
  if (!messages) throw new RangeError(`Unsupported language: ${code}`);
  activeMessages = messages;
}
