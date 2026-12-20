import assert from "node:assert/strict";
import test from "node:test";

import { pt } from "../../src/i18n/pt.js";
import { proposalMarker, proposalTitle } from "../../src/ui/proposal-display.js";

test("proposal titles fall back to a placeholder when the name is empty or blank", () => {
  assert.equal(proposalTitle("Offer A"), "Offer A");
  assert.equal(proposalTitle(""), pt.proposal.unnamed);
  assert.equal(proposalTitle("   "), pt.proposal.unnamed);
  assert.equal(proposalTitle(undefined), pt.proposal.unnamed);
});

test("proposal markers are decorative and cycle through the colour tones by position", () => {
  assert.equal(proposalMarker(0), '<span class="proposal-dot tone-0" aria-hidden="true"></span>');
  assert.match(proposalMarker(5), /tone-5/);
  assert.match(proposalMarker(6), /tone-0/);
});
