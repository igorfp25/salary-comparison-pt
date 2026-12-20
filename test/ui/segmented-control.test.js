import assert from "node:assert/strict";
import test from "node:test";

import { renderSegmentedControl } from "../../src/ui/segmented-control.js";

const choices = [["card", "Card"], ["cash", "Cash"]];

test("segmented controls render one radio per choice and check the selected one", () => {
  const html = renderSegmentedControl({ name: "method", legend: "Paid by", choices, selectedValue: "cash" });

  assert.match(html, /<fieldset class="segmented-field">\s*<legend>Paid by<\/legend>/);
  assert.match(html, /<input type="radio" name="method" value="card">\s*<span>Card<\/span>/);
  assert.match(html, /<input type="radio" name="method" value="cash" checked>\s*<span>Cash<\/span>/);
});

test("segmented controls can keep their legend for assistive technology only", () => {
  const html = renderSegmentedControl({ name: "view", legend: "View", choices, selectedValue: "card", hideLegend: true });

  assert.match(html, /<legend class="visually-hidden">View<\/legend>/);
});

test("segmented controls escape their names, values and labels", () => {
  const html = renderSegmentedControl({
    name: "\"x",
    legend: "<b>Legend</b>",
    choices: [["\"><img src=x>", "<i>Label</i>"]],
    selectedValue: "",
  });

  assert.doesNotMatch(html, /<img|<b>|<i>/);
});
