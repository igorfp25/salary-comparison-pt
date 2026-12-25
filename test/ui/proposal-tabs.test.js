import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { en } from "../../src/i18n/en.js";
import { setLanguage } from "../../src/i18n/language.js";
import { pt } from "../../src/i18n/pt.js";
import { formatMoney } from "../../src/ui/format.js";
import { renderProposalTabs } from "../../src/ui/proposal-tabs.js";

afterEach(() => setLanguage("pt"));

function render(results, selectedProposalId) {
  const container = { innerHTML: "" };
  renderProposalTabs(container, results, selectedProposalId);
  return container.innerHTML;
}

test("proposal tabs render one radio per proposal and check the proposal being edited", () => {
  const html = render([
    { id: "offer-a", name: "Offer A", annualNet: 1000 },
    { id: "offer-b", name: "Offer B", annualNet: 2000 },
  ], "offer-b");

  assert.equal(html.match(/type="radio" name="selected-proposal"/g).length, 2);
  assert.match(html, /id="proposal-tab-offer-a" value="offer-a">/);
  assert.match(html, /id="proposal-tab-offer-b" value="offer-b" checked>/);
  assert.match(html, /<label class="proposal-tab" for="proposal-tab-offer-b">/);
});

test("each tab shows its proposal's name, colour marker and annual net", () => {
  const html = render([
    { id: "offer-a", name: "Offer A", annualNet: 1000 },
    { id: "offer-b", name: "Offer B", annualNet: 2000 },
  ], "offer-a");

  assert.ok(html.includes(`${formatMoney(2000)} líquidos/ano`));
  assert.match(html, /tone-0[\s\S]*Offer A[\s\S]*tone-1[\s\S]*Offer B/);
});

test("proposal tabs escape identifiers and names and name unnamed proposals", () => {
  const html = render([
    { id: "\"><img src=x>", name: "<b>Offer</b>", annualNet: 0 },
    { id: "offer-b", name: "", annualNet: 0 },
  ], "");

  assert.doesNotMatch(html, /<img|<b>/);
  assert.match(html, /value="&quot;&gt;&lt;img src=x&gt;"/);
  assert.match(html, /&lt;b&gt;Offer&lt;\/b&gt;/);
  assert.ok(html.includes(pt.proposal.unnamed));
});

test("proposal tabs follow the active language", () => {
  setLanguage("en");
  const html = render([{ id: "offer-a", name: "", annualNet: 2000 }], "offer-a");

  assert.ok(html.includes("€2,000.00 net/year"));
  assert.ok(html.includes(en.proposal.unnamed));
});
