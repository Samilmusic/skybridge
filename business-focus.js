(() => {
  for (const demo of document.querySelectorAll('[data-bb-demo]')) {
    const row = demo.querySelector('[data-bb-tabs]');
    const tabs = [...row.querySelectorAll('button')];
    const panels = [...demo.querySelectorAll('[data-bb-scene]')];
    if (!tabs.length || tabs.length !== panels.length) continue;
    const select = (index, moveFocus = false) => {
      tabs.forEach((tab, i) => {
        const active = i === index;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        panels[i].hidden = !active;
        panels[i].toggleAttribute('data-active', active);
      });
      if (moveFocus) tabs[index].focus();
    };
    row.setAttribute('role', 'tablist');
    for (const [i, tab] of tabs.entries()) {
      tab.setAttribute('role', 'tab');
      panels[i].setAttribute('role', 'tabpanel');
      panels[i].setAttribute('aria-labelledby', tab.id);
      panels[i].tabIndex = 0;
      tab.addEventListener('click', () => select(i));
      tab.addEventListener('keydown', event => {
        let next;
        if (event.key === 'ArrowRight') next = (i + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') next = (i + tabs.length - 1) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else return;
        event.preventDefault();
        select(next, true);
      });
    }
    select(0);
    row.hidden = false;
  }
})();
