(function () {
  'use strict';

  function buildMenu(container) {
    if (!container) return null;

    // Chaque annonce est un bloc direct de la page, avec un id et un titre h2.
    var events = Array.from(container.children)
      .filter(function (section) { return section.id && !section.hidden; })
      .map(function (section) {
        var heading = section.querySelector('h2');
        return { section: section, title: heading ? heading.textContent.trim() : '' };
      })
      .filter(function (item) { return item.title; });
    if (events.length < 2) return null;

    var nav = document.createElement('nav');
    nav.className = 'event-jump-nav';
    nav.setAttribute('aria-label', 'Choisir un événement');
    var list = document.createElement('div');
    list.className = 'event-jump-list';

    events.forEach(function (item, index) {
      var link = document.createElement('a');
      link.className = 'event-jump-link';
      link.setAttribute('href', '#' + item.section.id);
      if (index === 0) link.setAttribute('aria-current', 'true');

      var image = item.section.querySelector('img[src]');
      if (image) {
        var thumbnail = document.createElement('img');
        thumbnail.src = image.src;
        thumbnail.alt = '';
        thumbnail.width = 68;
        thumbnail.height = 78;
        thumbnail.decoding = 'async';
        link.appendChild(thumbnail);
      }

      var label = document.createElement('span');
      label.textContent = item.title;
      link.appendChild(label);
      list.appendChild(link);
    });

    nav.appendChild(list);
    container.prepend(nav);
    return nav;
  }

  var menu = document.querySelector('.event-jump-nav')
    || buildMenu(document.querySelector('[data-event-menu]'));
  if (!menu) return;

  var main = menu.parentElement;
  var links = Array.from(menu.querySelectorAll('.event-jump-link[href^="#"]'));

  function select(id, updateUrl) {
    var link = links.find(function (item) { return item.getAttribute('href') === '#' + id; });
    var section = document.getElementById(id);
    if (!link || !section || section.parentElement !== main) return false;

    main.insertBefore(section, menu.nextElementSibling);
    links.forEach(function (item) {
      if (item === link) item.setAttribute('aria-current', 'true');
      else item.removeAttribute('aria-current');
    });

    if (updateUrl) history.replaceState(history.state, '', link.getAttribute('href'));
    return true;
  }

  links.forEach(function (link) {
    link.addEventListener('click', function (event) {
      var id = link.getAttribute('href').slice(1);
      if (!select(id, true)) return;
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: 'auto' });
    });
  });

  var initialId = window.location.hash.slice(1);
  if (initialId && select(initialId, false)) {
    requestAnimationFrame(function () { window.scrollTo({ top: 0, behavior: 'auto' }); });
  }

  window.addEventListener('hashchange', function () {
    select(window.location.hash.slice(1), false);
  });
}());
