/** `querySelector` for elements the page is known to contain: throws instead of returning null. */
// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- the caller names the element type, as querySelector's own signature allows
export function must<T extends Element>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`${selector} not found`);
  return el;
}
