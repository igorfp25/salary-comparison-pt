/** Matches every `{placeholder}` of a message, capturing its name. */
export const PLACEHOLDER_PATTERN = /\{(\w+)\}/g;

/**
 * Replaces named `{placeholders}` so translated messages can control their own word order.
 * Unknown placeholders are left untouched to make missing values visible.
 *
 * @param {string} template - Message with placeholders such as "{count} propostas".
 * @param {Record<string, string | number>} values - Values keyed by placeholder name.
 * @returns {string} The message with every known placeholder replaced.
 */
export function formatMessage(template, values) {
  return template.replace(PLACEHOLDER_PATTERN, (placeholder, key) => (Object.hasOwn(values, key) ? String(values[key]) : placeholder));
}
