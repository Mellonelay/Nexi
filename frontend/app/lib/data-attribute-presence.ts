/**
 * Set the presence of a layout data attribute without requiring toggleAttribute.
 * The unchanged branch avoids redundant mutations during resize measurement.
 */
export function setDataAttributePresence(
  element: Element,
  name: `data-${string}`,
  present: boolean,
): void {
  if (element.hasAttribute(name) === present) return;
  if (present) {
    element.setAttribute(name, '');
  } else {
    element.removeAttribute(name);
  }
}
