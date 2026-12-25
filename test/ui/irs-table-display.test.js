import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { findIrsTable, irsPt } from "../../src/data/irs-pt-brackets.js";
import { setLanguage } from "../../src/i18n/language.js";
import { dependentsText, irsTableLabel, translateOfficialText } from "../../src/ui/irs-table-display.js";

afterEach(() => setLanguage("pt"));

test("withholding tables are named by their number and official description", () => {
  assert.equal(irsTableLabel(findIrsTable("III")), "Tabela III - Casado, único titular");
  assert.equal(
    irsTableLabel(findIrsTable("IV")),
    "Tabela IV - Não casado ou casado dois titulares sem dependentes - Pessoa com deficiência",
  );
});

test("dependants are counted in the singular for one and in the plural otherwise", () => {
  assert.equal(dependentsText(1), "1 dependente");
  assert.equal(dependentsText(0), "0 dependentes");
  assert.equal(dependentsText(3), "3 dependentes");
});

test("in English, withholding tables and dependants are named in English", () => {
  setLanguage("en");

  assert.equal(irsTableLabel(findIrsTable("III")), "Table III - Married, single earner");
  assert.equal(dependentsText(1), "1 dependant");
  assert.equal(dependentsText(2), "2 dependants");
  assert.equal(translateOfficialText(irsPt.area), "Mainland Portugal");
});

test("official text is shown as published in Portuguese, and in English when it has no translation", () => {
  assert.equal(translateOfficialText(irsPt.area), irsPt.area);

  setLanguage("en");
  assert.equal(irsTableLabel({ id: "III", description: "Casado, um titular" }), "Table III - Casado, um titular");
});
