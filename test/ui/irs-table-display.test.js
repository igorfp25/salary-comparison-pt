import assert from "node:assert/strict";
import test from "node:test";

import { findIrsTable } from "../../src/data/irs-pt-brackets.js";
import { dependentsText, irsTableLabel } from "../../src/ui/irs-table-display.js";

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
