import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { createProposal } from "../../src/domain/proposal.js";
import { giveDefaultName, translateDefaultNames } from "../../src/features/default-names.js";
import { en } from "../../src/i18n/en.js";
import { setLanguage } from "../../src/i18n/language.js";
import { pt } from "../../src/i18n/pt.js";

afterEach(() => setLanguage("pt"));

function proposalNamedByTheApp(defaultName) {
  const proposal = createProposal();
  giveDefaultName(proposal, defaultName);
  return proposal;
}

// Changes the language and returns the names the proposals have in it.
function namesIn(code, proposals) {
  setLanguage(code);
  translateDefaultNames(proposals);
  return proposals.map((proposal) => proposal.name);
}

test("names given by the app follow the language, there and back", () => {
  const defaultNames = [{ example: "current" }, { example: "newOffer" }, { number: 3 }, { number: 12 }];
  const portugueseNames = [pt.examples.current, pt.examples.newOffer, "Proposta 3", "Proposta 12"];
  const englishNames = [en.examples.current, en.examples.newOffer, "Proposal 3", "Proposal 12"];
  const proposals = defaultNames.map(proposalNamedByTheApp);
  assert.deepEqual(proposals.map((proposal) => proposal.name), portugueseNames);

  assert.deepEqual(namesIn("en", proposals), englishNames);
  assert.deepEqual(namesIn("pt", proposals), portugueseNames);
});

test("a proposal named while the page is in English gets its Portuguese name later", () => {
  setLanguage("en");
  const proposal = proposalNamedByTheApp({ number: 3 });
  assert.equal(proposal.name, "Proposal 3");

  assert.deepEqual(namesIn("pt", [proposal]), ["Proposta 3"]);
});

test("names typed by the user never change, even when the app has a name like them in some language", () => {
  const typedNames = ["Empresa X", "", "2027", "Proposta 7", "Proposal 1", "Proposal 3", en.examples.current, pt.examples.newOffer];
  const proposals = typedNames.map((typedName) => {
    const proposal = proposalNamedByTheApp({ number: 3 });
    proposal.name = typedName;
    return proposal;
  });

  for (const code of ["en", "pt", "en"]) {
    assert.deepEqual(namesIn(code, proposals), typedNames, `after changing to ${code}`);
  }
});

test("a renamed proposal keeps the names the user types, even the one the app first gave it", () => {
  const proposal = proposalNamedByTheApp({ number: 3 });
  proposal.name = "Empresa X";
  namesIn("en", [proposal]);

  proposal.name = "Proposta 3";

  assert.deepEqual(namesIn("pt", [proposal]), ["Proposta 3"]);
  assert.deepEqual(namesIn("en", [proposal]), ["Proposta 3"]);
});

test("a name that is edited and put back before the language changes still follows it", () => {
  const proposal = proposalNamedByTheApp({ number: 3 });
  proposal.name = "Proposta 3 (Lisboa)";
  proposal.name = "Proposta 3";

  assert.deepEqual(namesIn("en", [proposal]), ["Proposal 3"]);
});

test("naming a proposal changes nothing else in it, so an exported file has no trace of who chose the name", () => {
  const proposal = createProposal();
  const before = structuredClone(proposal);

  giveDefaultName(proposal, { number: 3 });

  assert.deepEqual(proposal, { ...before, name: "Proposta 3" });
});

test("proposals the app did not name, such as imported ones, keep their names", () => {
  const imported = createProposal("Proposta 3");

  assert.deepEqual(namesIn("en", [imported]), ["Proposta 3"]);
  assert.deepEqual(namesIn("pt", [imported]), ["Proposta 3"]);
});
