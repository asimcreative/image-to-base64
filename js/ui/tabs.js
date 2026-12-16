/**
 * Accessible tabs (WAI-ARIA tabs pattern with automatic activation):
 * arrow keys, Home and End move between tabs; only the active tab is in
 * the Tab order.
 *
 * @param {HTMLElement} list element with role="tablist"
 * @param {(id: string) => void} [onChange]
 */
export function initTabs(list, onChange) {
  const tabs = /** @type {HTMLButtonElement[]} */ ([...list.querySelectorAll('[role="tab"]')]);

  /** @param {HTMLButtonElement} tab @param {boolean} [focus] */
  const select = (tab, focus = false) => {
    for (const other of tabs) {
      const active = other === tab;
      other.setAttribute('aria-selected', String(active));
      other.tabIndex = active ? 0 : -1;
      const panel = document.getElementById(other.getAttribute('aria-controls') ?? '');
      if (panel) panel.hidden = !active;
    }
    if (focus) tab.focus();
    onChange?.(tab.id);
  };

  list.addEventListener('click', (event) => {
    const tab = /** @type {HTMLElement} */ (event.target).closest('[role="tab"]');
    if (tab) select(/** @type {HTMLButtonElement} */ (tab));
  });

  list.addEventListener('keydown', (event) => {
    const index = tabs.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
    if (index === -1) return;
    let next = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    if (next === -1) return;
    event.preventDefault();
    select(tabs[next], true);
  });

  return {
    /** @param {string} id */
    show(id) {
      const tab = tabs.find((t) => t.id === id);
      if (tab) select(tab);
    },
  };
}
