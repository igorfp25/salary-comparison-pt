import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { setLanguage } from "../../src/i18n/language.js";
import { formatDate, formatMoney, formatNumber, formatPercent } from "../../src/ui/format.js";

afterEach(() => setLanguage("pt"));

test("formatMoney uses Portuguese euro formatting and rounds to cents", () => {
  assert.match(formatMoney(1234.5), /^1234,50\s€$/);
  assert.match(formatMoney(1.005), /^1,01\s€$/);
});

test("formatPercent formats fractions as Portuguese percentages", () => {
  assert.match(formatPercent(0.2), /^20\s?%$/);
  assert.match(formatPercent(0.1334), /^13,34\s?%$/);
});

test("formatPercent can keep a fixed number of decimals, as published tables do", () => {
  assert.match(formatPercent(0.125, 2), /^12,50\s?%$/);
  assert.match(formatPercent(0, 2), /^0,00\s?%$/);
  assert.match(formatPercent(0.053, 1), /^5,3\s?%$/);
  assert.match(formatPercent(0.16, 1), /^16,0\s?%$/);
});

test("formatNumber formats plain numbers in Portuguese, optionally with fixed decimals", () => {
  assert.equal(formatNumber(2.6, 2), "2,60");
  assert.equal(formatNumber(1273.85, 2), "1273,85");
  assert.equal(formatNumber(1), "1");
  assert.equal(formatNumber(1.5), "1,5");
});

test("formatDate shows a calendar date in full, on the same day in every time zone", () => {
  assert.equal(formatDate("2026-01-01"), "1 de janeiro de 2026");
  assert.equal(formatDate("2026-12-31"), "31 de dezembro de 2026");
});

test("every format follows the active language", () => {
  setLanguage("en");
  assert.equal(formatMoney(1234.5), "€1,234.50");
  assert.equal(formatPercent(0.1334), "13.34%");
  assert.equal(formatPercent(0.125, 2), "12.50%");
  assert.equal(formatNumber(1273.85, 2), "1,273.85");
  assert.equal(formatDate("2026-01-01"), "1 January 2026");

  // Formatters are reused, so changing back must not leave any English one in use.
  setLanguage("pt");
  assert.match(formatMoney(1234.5), /^1234,50\s€$/);
  assert.match(formatPercent(0.125, 2), /^12,50\s?%$/);
});
