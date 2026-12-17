import assert from "node:assert/strict";
import test from "node:test";

import { formatMoney, formatPercent } from "../../src/ui/format.js";

test("formatMoney uses Portuguese euro formatting and rounds to cents", () => {
  assert.match(formatMoney(1234.5), /^1234,50\s€$/);
  assert.match(formatMoney(1.005), /^1,01\s€$/);
});

test("formatPercent formats fractions as Portuguese percentages", () => {
  assert.match(formatPercent(0.2), /^20\s?%$/);
  assert.match(formatPercent(0.1334), /^13,34\s?%$/);
});
