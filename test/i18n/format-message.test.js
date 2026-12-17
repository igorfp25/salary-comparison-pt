import assert from "node:assert/strict";
import test from "node:test";

import { formatMessage } from "../../src/i18n/format-message.js";
import { pt } from "../../src/i18n/pt.js";

test("formatMessage replaces every known placeholder", () => {
  assert.equal(formatMessage("{count} de {total}", { count: 2, total: 5 }), "2 de 5");
  assert.equal(formatMessage(pt.proposal.defaultName, { number: 3 }), "Proposta 3");
});

test("formatMessage keeps unknown or inherited placeholders visible", () => {
  assert.equal(formatMessage("{missing} {toString}", {}), "{missing} {toString}");
});
