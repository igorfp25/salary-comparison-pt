const FOCUSABLE_CONTROLS = "input, select, button";

/**
 * Re-renders a container without losing the keyboard position: when a control inside it had the
 * focus, the equivalent control in the new markup receives the focus again.
 *
 * Controls are matched by their item row (`data-id`), `name` or `data-action`, and radio value,
 * which stay the same when the same state is rendered again.
 *
 * @param {HTMLElement} container - The element whose content `render` replaces.
 * @param {() => void} render - Replaces the container's content.
 */
export function renderPreservingFocus(container, render) {
  const focusedKey = focusedControlKey(container);
  render();
  if (focusedKey === null) return;

  const control = [...container.querySelectorAll(FOCUSABLE_CONTROLS)]
    .find((candidate) => controlKey(candidate) === focusedKey);
  // The control is already in view, so moving the focus back must not scroll the page.
  control?.focus({ preventScroll: true });
}

function focusedControlKey(container) {
  const active = container.ownerDocument?.activeElement;
  return active && active !== container && container.contains(active) ? controlKey(active) : null;
}

function controlKey(control) {
  return JSON.stringify([
    control.closest("[data-id]")?.dataset.id ?? null,
    control.getAttribute("name"),
    control.dataset.action ?? null,
    control.type === "radio" ? control.value : null,
  ]);
}
