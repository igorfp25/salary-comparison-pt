import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { en } from "../../src/i18n/en.js";
import { setLanguage } from "../../src/i18n/language.js";
import { pt } from "../../src/i18n/pt.js";
import { renderStaticText } from "../../src/ui/static-text.js";

afterEach(() => setLanguage("pt"));

// Provides a page with a heading and a labelled region, the two ways an element can name a message.
function createPage() {
  const heading = { dataset: { i18n: "configuration.title" }, textContent: "" };
  const region = {
    dataset: { i18nLabel: "results.summary.label" },
    attributes: {},
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
  };
  const elements = { "[data-i18n]": [heading], "[data-i18n-label]": [region] };
  return { documentElement: { lang: "" }, title: "", heading, region, querySelectorAll: (selector) => elements[selector] };
}

function pageText({ documentElement, title, heading, region }) {
  return { lang: documentElement.lang, title, heading: heading.textContent, region: region.attributes["aria-label"] };
}

test("the page skeleton is written in the active language, and again when it changes", () => {
  const page = createPage();
  const expectedText = (copy) => ({
    lang: copy.language.code,
    title: copy.page.title,
    heading: copy.configuration.title,
    region: copy.results.summary.label,
  });

  renderStaticText(page);
  assert.deepEqual(pageText(page), expectedText(pt));

  setLanguage("en");
  renderStaticText(page);
  assert.deepEqual(pageText(page), expectedText(en));
});
