import assert from "node:assert/strict";
import test from "node:test";

import { escapeHtml } from "../../src/ui/html.js";

test("escapeHtml replaces every HTML-significant character", () => {
  assert.equal(escapeHtml(`<a href="x" title='y'>&</a>`), "&lt;a href=&quot;x&quot; title=&#039;y&#039;&gt;&amp;&lt;/a&gt;");
});

test("escapeHtml converts non-string values to text", () => {
  assert.equal(escapeHtml(42), "42");
  assert.equal(escapeHtml(null), "null");
});
