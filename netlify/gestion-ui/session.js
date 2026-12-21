'use strict';
(() => {
  if (!/^[\w-]{43}$/.test(document.body.dataset.espace)) return location.replace('/gestion/');
  document.body.hidden = false;
  const menu = document.getElementById('compte');
  const rubriques = document.getElementById('rubriques');
  addEventListener('click',e=>{ if (!rubriques.contains(e.target)) rubriques.open = false; });
  addEventListener('keydown',e=>{
    if (e.key === 'Escape' && rubriques.open) {
      rubriques.open = false;
      rubriques.querySelector('summary').focus();
    }
  });
  const bouton = document.getElementById('sortir');
  const canal = 'BroadcastChannel' in window ? new BroadcastChannel('gestion-session') : null;
  const quitter = () => {
    document.body.hidden = true;
    location.replace('/gestion/');
  };
  if (canal) canal.onmessage = quitter;
  addEventListener('click', e => { if (!menu.contains(e.target)) menu.open = false; });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && menu.open) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
  bouton.onclick = async () => {
    bouton.disabled = true;
    try {
      const r = await fetch('/api/gestion', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sortir' }), redirect: 'error'
      });
      if (r.status !== 204) throw new Error();
      canal?.postMessage('sortie');
      quitter();
    } catch {
      document.getElementById('sortie-erreur').hidden = false;
      bouton.disabled = false;
    }
  };
  const limite = performance.now() + Number(document.body.dataset.duree);
  async function verifier() {
    if (performance.now() >= limite) return quitter();
    try {
      const r = await fetch('/gestion/session', { cache: 'no-store', redirect: 'error' });
      if (r.status === 401 || (r.ok && await r.text() !== document.body.dataset.espace)) quitter();
    } catch { /* Les brouillons restent disponibles jusqu’à la fin de la session. */ }
  }
  addEventListener('pageshow', e => { if (e.persisted) quitter(); });
  addEventListener('pagehide', () => { document.body.hidden = true; });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) verifier(); });
  setInterval(() => { if (!document.hidden) verifier(); }, 5 * 60 * 1000);
  setTimeout(quitter, Number(document.body.dataset.duree));
})();
