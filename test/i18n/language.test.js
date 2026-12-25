import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { en } from "../../src/i18n/en.js";
import { getMessages, LANGUAGES, setLanguage } from "../../src/i18n/language.js";
import { pt } from "../../src/i18n/pt.js";

afterEach(() => setLanguage("pt"));

test("the interface starts in Portuguese", () => {
  assert.equal(getMessages(), pt);
});

test("the interface is available in Portuguese and English, each named in its own language", () => {
  assert.deepEqual(LANGUAGES.map(({ language }) => [language.code, language.name]), [["pt", "Português"], ["en", "English"]]);
});

test("changing the language changes the messages, and it can be changed back", () => {
  setLanguage("en");
  assert.equal(getMessages(), en);

  setLanguage("pt");
  assert.equal(getMessages(), pt);
});

test("an unsupported language is rejected and leaves the active one in place", () => {
  setLanguage("en");

  assert.throws(() => setLanguage("xx"), RangeError);
  assert.equal(getMessages(), en);
});
