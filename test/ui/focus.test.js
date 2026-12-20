import assert from "node:assert/strict";
import test from "node:test";

import { renderPreservingFocus } from "../../src/ui/focus.js";

// A minimal control double: an optional item row, a name or action, and a radio value.
function createControl({ rowId = null, name = null, action, type = "text", value = "" }, document) {
  const control = {
    type,
    value,
    dataset: action ? { action } : {},
    focusOptions: null,
    getAttribute: (attribute) => (attribute === "name" ? name : null),
    closest: () => (rowId === null ? null : { dataset: { id: rowId } }),
    focus(options) {
      document.activeElement = control;
      control.focusOptions = options;
    },
  };
  return control;
}

// A container whose content is a list of controls; rendering replaces them with new objects.
function createContainer(document) {
  const container = {
    ownerDocument: document,
    controls: [],
    contains: (element) => container.controls.includes(element),
    querySelectorAll: () => container.controls,
  };
  return container;
}

test("the equivalent control receives the focus again after a re-render", () => {
  const document = { activeElement: null };
  const container = createContainer(document);
  const specs = [
    { name: "name" },
    { rowId: "item-1", name: "type", type: "select-one" },
    { rowId: "item-2", name: "type", type: "select-one" },
  ];
  container.controls = specs.map((spec) => createControl(spec, document));
  container.controls[2].focus();

  renderPreservingFocus(container, () => {
    container.controls = specs.map((spec) => createControl(spec, document));
  });

  assert.equal(document.activeElement, container.controls[2]);
  assert.deepEqual(container.controls[2].focusOptions, { preventScroll: true });
});

test("radio buttons are matched by value and buttons by their action", () => {
  const document = { activeElement: null };
  const container = createContainer(document);
  const specs = [
    { name: "method", type: "radio", value: "card" },
    { name: "method", type: "radio", value: "cash" },
    { action: "add-income", type: "button" },
  ];

  for (const index of [1, 2]) {
    container.controls = specs.map((spec) => createControl(spec, document));
    container.controls[index].focus();
    renderPreservingFocus(container, () => {
      container.controls = specs.map((spec) => createControl(spec, document));
    });
    assert.equal(document.activeElement, container.controls[index]);
  }
});

test("the focus is left alone when it was outside the container or the control is gone", () => {
  const document = { activeElement: null };
  const container = createContainer(document);
  const outside = createControl({ name: "outside" }, document);
  outside.focus();

  renderPreservingFocus(container, () => {
    container.controls = [createControl({ name: "name" }, document)];
  });
  assert.equal(document.activeElement, outside);

  const removed = container.controls[0];
  removed.focus();
  renderPreservingFocus(container, () => {
    container.controls = [createControl({ name: "other" }, document)];
  });
  assert.equal(container.controls[0].focusOptions, null, "an unrelated control is not focused");
  assert.equal(document.activeElement, removed);
});
