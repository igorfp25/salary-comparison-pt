import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const stylesheet = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

// Scripts show and hide content with the hidden attribute (the export password fields, the
// configuration panel, detail lines). The browser's default rule for it loses to any component
// display rule, which once left the export password fields visible while "hidden"; this guards the
// global rule that prevents it. It is a text check because the tests run without a browser.
test("the stylesheet keeps the hidden attribute authoritative over component display rules", () => {
  assert.match(stylesheet, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
});
