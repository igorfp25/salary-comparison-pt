import { getMessages } from "../i18n/language.js";

/**
 * Writes the text of the page skeleton in the active language, because index.html has none of its
 * own. Its elements name the message they show with a path such as "configuration.title", in
 * `data-i18n` for their content or in `data-i18n-label` for their accessible name.
 *
 * @param {Document} page - The page's document.
 */
export function renderStaticText(page) {
  const copy = getMessages();
  page.documentElement.lang = copy.language.code;
  page.title = copy.page.title;
  page.querySelectorAll("[data-i18n]").forEach((element) => {
    element.textContent = messageAt(copy, element.dataset.i18n);
  });
  page.querySelectorAll("[data-i18n-label]").forEach((element) => {
    element.setAttribute("aria-label", messageAt(copy, element.dataset.i18nLabel));
  });
}

/**
 * Finds the message an element of index.html names.
 *
 * @param {object} copy - The messages of a language.
 * @param {string} path - The message's path, such as "configuration.title".
 * @returns {string} The message.
 */
export function messageAt(copy, path) {
  return path.split(".").reduce((group, key) => group[key], copy);
}
