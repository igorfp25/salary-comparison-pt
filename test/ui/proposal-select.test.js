import assert from "node:assert/strict";
import test from "node:test";

import { renderProposalSelect } from "../../src/ui/proposal-select.js";

test("proposal select renders one option per proposal and selects the active one", () => {
  const select = { innerHTML: "", value: "" };

  renderProposalSelect(select, [
    { id: "offer-a", name: "Offer A" },
    { id: "offer-b", name: "Offer B" },
  ], "offer-b");

  assert.equal(select.innerHTML, '<option value="offer-a">Offer A</option><option value="offer-b">Offer B</option>');
  assert.equal(select.value, "offer-b");
});

test("proposal select escapes both option values and labels", () => {
  const select = { innerHTML: "", value: "" };

  renderProposalSelect(select, [{ id: "\"><img src=x>", name: "<b>Offer</b>" }], "");

  assert.doesNotMatch(select.innerHTML, /<img|<b>/);
  assert.match(select.innerHTML, /value="&quot;&gt;&lt;img src=x&gt;"/);
  assert.match(select.innerHTML, />&lt;b&gt;Offer&lt;\/b&gt;</);
});
