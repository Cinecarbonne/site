// Les encarts sur mesure restent dans le HTML. Seuls ceux qui portent
// data-encart peuvent être remplacés par une version publiée de la gestion.
(() => {
  'use strict';
  const page = document.querySelector('[data-event-menu]');
  const zone = page || document.getElementById('program_panel');
  if (!zone) return;
  const originaux = new Map(Array.from(zone.querySelectorAll(':scope > [data-encart]'),n=>[n.dataset.encart,n]));
  const ajouts = [];
  const reserves = new Map();
  const manuels = new Set(Array.from(zone.children,n=>n.id).filter(Boolean));
  const vide = document.createElement('p');
  vide.className = 'ev-absence';
  vide.textContent = 'Aucun événement annoncé pour le moment.';
  let precedent = '[]', sequence = 0;
  async function charger() {
    const numero = ++sequence;
    try {
      const r = await fetch('/data/evenements.json',{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(15000)});
      if (!r.ok) return;
      const {encarts} = await r.json();
      const contenu = JSON.stringify(encarts);
      if (numero !== sequence || contenu === precedent || !Array.isArray(encarts)) return;
      const blocs = encarts.map(({id,fiche})=>{
        const original = originaux.get(id);
        const nouveau = id.startsWith('evenement-');
        if (!original && (manuels.has(id) || (!nouveau && (page || id !== 'recrutement')))) return null;
        const element = !fiche ? null : page ? Encarts.encart(id,fiche) :
          fiche.avecBandeau ? Encarts.bandeau(id,fiche) : null;
        return {original,element};
      }).filter(Boolean);
      for (const n of ajouts.splice(0)) n.remove();
      for (const [n,repere] of reserves) repere.replaceWith(n);
      reserves.clear();
      const avant = document.createDocumentFragment();
      for (const {original,element} of blocs) {
        if (original) {
          const repere = document.createComment('Encart sur mesure');
          original.replaceWith(repere);
          reserves.set(original,repere);
        }
        if (!element) continue;
        if (original) reserves.get(original).before(element);
        else avant.append(element);
        ajouts.push(element);
      }
      zone.prepend(avant);
      if (page) {
        page.dispatchEvent(new Event('encarts-changes'));
        vide.remove();
        if (!page.querySelector(':scope > [id] h2')) page.append(vide);
      }
      precedent = contenu;
    } catch { /* En cas de coupure, conserver le dernier affichage ou le HTML d’origine. */ }
  }
  charger();
  CineSeances.watchDayChange(charger);
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) charger(); });
})();
