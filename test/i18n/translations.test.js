import assert from "node:assert/strict";
import test from "node:test";

import { irsPt } from "../../src/data/irs-pt-brackets.js";
import { PLACEHOLDER_PATTERN } from "../../src/i18n/format-message.js";
import { LANGUAGES } from "../../src/i18n/language.js";
import { pt } from "../../src/i18n/pt.js";

// Every other language is compared with Portuguese, the default one.
const translations = LANGUAGES.filter((messages) => messages !== pt);

// Lists every message with its path, such as ["proposal.name", "Nome da proposta"]. The official
// text is left out, because Portuguese shows it as published and so has nothing to translate.
function listMessages({ irsTable: { officialText, ...irsTable }, ...messages }) {
  return flatten({ ...messages, irsTable });
}

function flatten(group, path = []) {
  return Object.entries(group).flatMap(([key, value]) => (
    typeof value === "string" ? [[[...path, key].join("."), value]] : flatten(value, [...path, key])
  ));
}

function placeholders(message) {
  return [...message.matchAll(PLACEHOLDER_PATTERN)].map((match) => match[1]).sort();
}

test("every language has the same messages as Portuguese, and none is empty", () => {
  const expectedPaths = listMessages(pt).map(([path]) => path).sort();

  for (const messages of translations) {
    const { code } = messages.language;
    assert.deepEqual(listMessages(messages).map(([path]) => path).sort(), expectedPaths, code);
    for (const [path, message] of listMessages(messages)) assert.notEqual(message.trim(), "", `${code}: ${path}`);
  }
});

test("translated messages keep the placeholders of the Portuguese ones", () => {
  for (const messages of translations) {
    const translated = new Map(listMessages(messages));
    for (const [path, message] of listMessages(pt)) {
      assert.deepEqual(placeholders(translated.get(path)), placeholders(message), `${messages.language.code}: ${path}`);
    }
  }
});

// The data file keeps this text as published. When a new despacho changes it, this test asks for
// the new translation; until then the interface shows the official text.
test("every language translates the official text of the withholding tables, and nothing else", () => {
  const officialText = [irsPt.area, ...irsPt.tables.map((table) => table.description)].sort();

  assert.deepEqual(pt.irsTable.officialText, {});
  for (const messages of translations) {
    assert.deepEqual(Object.keys(messages.irsTable.officialText).sort(), officialText, messages.language.code);
  }
});
