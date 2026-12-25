import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { createProposal } from "../../src/domain/proposal.js";
import { giveDefaultName } from "../../src/features/default-names.js";
import { initialiseLanguageSwitch } from "../../src/features/switch-language.js";
import { en } from "../../src/i18n/en.js";
import { getMessages, setLanguage } from "../../src/i18n/language.js";

afterEach(() => setLanguage("pt"));

// Provides a state with one of the app's examples and a proposal the user named.
function createState() {
  const example = createProposal();
  giveDefaultName(example, { example: "current" });
  return { proposals: [example, createProposal("Empresa X")], selectedProposalId: example.id };
}

// Connects a language selector and returns it with a function that chooses a language in it.
function connectSelector(state, renderPage = () => {}) {
  const listeners = new Map();
  const select = { innerHTML: "", value: "pt", addEventListener: (name, listener) => listeners.set(name, listener) };
  initialiseLanguageSwitch({ state, select, renderPage });

  const chooseLanguage = (code) => {
    select.value = code;
    listeners.get("change")();
  };
  return { select, chooseLanguage };
}

test("choosing a language changes it and then renders the page again", () => {
  const renderedCopies = [];
  const { select, chooseLanguage } = connectSelector(createState(), () => renderedCopies.push(getMessages()));
  assert.match(select.innerHTML, /<option value="en"/);
  assert.deepEqual(renderedCopies, [], "nothing is rendered until a language is chosen");

  chooseLanguage("en");

  assert.equal(renderedCopies.length, 1);
  assert.equal(renderedCopies[0], en);
});

test("changing the language translates the names given by the app and nothing else in the proposals", () => {
  const state = createState();
  const before = structuredClone(state);
  const { chooseLanguage } = connectSelector(state);

  chooseLanguage("en");

  before.proposals[0].name = en.examples.current;
  assert.deepEqual(state, before);
});
