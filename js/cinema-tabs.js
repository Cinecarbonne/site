(function () {
  'use strict';

  var menu = document.querySelector('[data-cinema-tabs]');
  if (!menu) return;

  var tabs = Array.from(menu.querySelectorAll('a[href^="#"]'));
  var panels = tabs.map(function (tab) {
    return document.getElementById(tab.hash.slice(1));
  });
  if (!tabs.length || panels.some(function (panel) { return !panel; })) return;

  function activate(selected) {
    tabs.forEach(function (tab, index) {
      var isSelected = index === selected;
      tab.tabIndex = isSelected ? 0 : -1;
      tab.setAttribute('aria-selected', String(isSelected));
      panels[index].hidden = !isSelected;
    });
  }

  function selectFromHash() {
    var match = tabs.findIndex(function (tab) { return tab.hash === location.hash; });
    if (match !== -1) activate(match);
  }

  menu.setAttribute('role', 'tablist');
  tabs.forEach(function (tab, index) {
    var panel = panels[index];
    tab.id = panel.id + '-onglet';
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panel.tabIndex = 0;

    tab.addEventListener('click', function (event) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      activate(index);
      history.replaceState(history.state, '', tab.hash);
    });

    tab.addEventListener('keydown', function (event) {
      var next;
      switch (event.key) {
        case 'ArrowLeft': next = (index + tabs.length - 1) % tabs.length; break;
        case 'ArrowRight': next = (index + 1) % tabs.length; break;
        case 'Home': next = 0; break;
        case 'End': next = tabs.length - 1; break;
        case ' ': next = index; break;
        default: return;
      }
      event.preventDefault();
      activate(next);
      tabs[next].focus();
      history.replaceState(history.state, '', tabs[next].hash);
    });
  });

  activate(0);
  selectFromHash();
  window.addEventListener('hashchange', selectFromHash);
}());
