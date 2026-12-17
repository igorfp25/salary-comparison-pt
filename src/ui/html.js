/**
 * Escapes a value for safe interpolation into HTML text or quoted attribute values.
 *
 * @param {unknown} value - Any value; it is converted to a string first.
 * @returns {string} The value with HTML-significant characters replaced by entities.
 */
export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
