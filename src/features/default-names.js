import { formatMessage } from "../i18n/format-message.js";
import { getMessages } from "../i18n/language.js";

// The name the app gave to each proposal, and what that name stands for. The words alone cannot
// tell who chose a name, because the user may type the same ones, such as "Proposal 1" on the
// Portuguese page. Kept apart from the proposals, so it is never exported.
const givenNames = new WeakMap();

/**
 * Names a proposal on the app's behalf, in the active language. The name follows the language until
 * the user changes it.
 *
 * @param {object} proposal - The proposal, updated in place.
 * @param {{ example: string } | { number: number }} defaultName - What the name stands for: one of
 *   the `examples` messages, by its key, or the number of a duplicated proposal.
 */
export function giveDefaultName(proposal, defaultName) {
  proposal.name = defaultNameText(defaultName);
  givenNames.set(proposal, { defaultName, text: proposal.name });
}

/**
 * Writes the names given by the app again, in the active language. Any other name, typed by the
 * user or read from a file, is the user's data and stays as it is.
 *
 * @param {object[]} proposals - The proposals, updated in place.
 */
export function translateDefaultNames(proposals) {
  for (const proposal of proposals) {
    const givenName = givenNames.get(proposal);
    if (givenName === undefined) continue;

    if (proposal.name === givenName.text) {
      giveDefaultName(proposal, givenName.defaultName);
    } else {
      // The user renamed the proposal, so whatever it is called from now on is their choice.
      givenNames.delete(proposal);
    }
  }
}

function defaultNameText({ example, number }) {
  const { examples, proposal } = getMessages();
  return example === undefined ? formatMessage(proposal.defaultName, { number }) : examples[example];
}
