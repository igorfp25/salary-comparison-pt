import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { pt } from "../src/i18n/pt.js";
import { messageAt } from "../src/ui/static-text.js";

// These are text checks because the tests run without a browser.
const page = readFileSync(new URL("../index.html", import.meta.url), "utf8").replace(/<!--.*?-->/gs, "");
const body = page.slice(page.indexOf("<body>"));

test("the page has no text of its own, so all of it can be translated", () => {
  const text = body.replace(/<[^>]*>/g, "").trim();

  // The euro sign is the app's logo.
  assert.equal(text, "€");
  assert.doesNotMatch(body, /\s(aria-label|title|placeholder|alt)=/);
});

// Only Portuguese is checked, because every other language is tested to have the same messages.
test("every message the page names exists", () => {
  const paths = [...body.matchAll(/data-i18n(?:-label)?="([^"]*)"/g)].map((match) => match[1]);

  assert.ok(paths.length > 0);
  for (const path of paths) assert.equal(typeof messageAt(pt, path), "string", path);
});

test("until its scripts run, the page has the language and title of its default language", () => {
  assert.ok(page.includes(`<html lang="${pt.language.code}">`));
  assert.ok(page.includes(`<title>${pt.page.title}</title>`));
});
