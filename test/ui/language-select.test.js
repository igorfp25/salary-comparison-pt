import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { setLanguage } from "../../src/i18n/language.js";
import { renderLanguageOptions } from "../../src/ui/language-select.js";

afterEach(() => setLanguage("pt"));

function render() {
  const select = { innerHTML: "" };
  renderLanguageOptions(select);
  return select.innerHTML;
}

test("the language selector lists every language by its abbreviation, with the active one selected", () => {
  assert.equal(render(), '<option value="pt" lang="pt" title="Português" selected>PT</option><option value="en" lang="en" title="English">EN</option>');

  setLanguage("en");
  assert.equal(render(), '<option value="pt" lang="pt" title="Português">PT</option><option value="en" lang="en" title="English" selected>EN</option>');
});
