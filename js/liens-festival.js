(function () {
  'use strict';

  // Les anciens liens directs des trois rubriques continuent d'ouvrir leur contenu.
  var festivalSections = [
    '#partenaires-festival-2027',
    '#concours-courts-metrages-2027',
    '#palmares-2026'
  ];

  function openFestivalSection() {
    if (festivalSections.includes(location.hash)) {
      location.replace('festival.html' + location.hash);
    }
  }

  openFestivalSection();
  window.addEventListener('hashchange', openFestivalSection);
}());
