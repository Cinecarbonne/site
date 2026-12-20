'use strict';

let partages = new Map();
let equipeLue = false;
const messagePartage = 'Visible par l’équipe uniquement. Le site public reste inchangé.';

function etatFiche(d) {
  if (d.brouillon) return d.ancien ? 'À partager' : 'Brouillon';
  const c = enLigne.get(d.id);
  if (c?.retire) return 'Retirée du site';
  if (c && c.revision === d.revision) return 'Publiée';
  return d.revision ? 'Partagée' : 'Sur le site';
}
function conflitEquipe(id) {
  const d = dossiers.get(id);
  return d?.brouillon && (d.revision || null) !== (partages.get(id)?.revision || null);
}
function appliquerEquipe(lignes) {
  partages = new Map(lignes.map(d => [d.id,d]));
  equipeLue = true;
  compterPublications();
}
async function requeteEquipe(nom, body) {
  const headers = { 'X-Espace':document.body.dataset.espace };
  if (typeof body === 'string') headers['Content-Type'] = 'application/json';
  const r = await fetch('/gestion/' + nom, {
    method: body ? 'POST' : 'GET', body, headers, cache:'no-store', redirect:'error',
    signal: AbortSignal.timeout(30000)
  }).catch(() => { throw new Error('Connexion interrompue. Ton brouillon est conservé. Clique sur Actualiser pour vérifier le partage.'); });
  if (r.ok) return r;
  if (r.status === 401 || r.status === 403) throw new Error('Reconnecte-toi avec le même compte pour partager ton brouillon.');
  if (r.status === 409) {
    equipeLue = false;
    const horaire = (await r.text()) === 'horaire';
    throw new Error((horaire ? 'Ce créneau est occupé dans le programme partagé.' : 'Le programme a changé depuis ta dernière lecture.') +
      ' Ton brouillon est conservé. Ferme cette fenêtre et clique sur Actualiser.');
  }
  if (r.status === 422) throw new Error('Fiche incomplète ou image indisponible. Vérifie ton brouillon, il est conservé.');
  if (r.status === 413) throw new Error('Le partage est trop volumineux. Ton brouillon est conservé.');
  throw new Error('Partage impossible pour le moment. Ton brouillon est conservé.');
}

// Le réencodage conserve l’original sur l’appareil, sans transmettre son nom ni ses métadonnées.
async function copieImage(cle) {
  const fichier = fichiersLocaux.get(cle);
  if (!fichier) throw new Error('Une image locale manque. Ajoute-la à nouveau avant de partager.');
  const bitmap = await createImageBitmap(fichier);
  try {
    const toile = document.createElement('canvas');
    for (const largeur of [2560, 1920, 1280]) {
      const ratio = Math.min(1, largeur / Math.max(bitmap.width, bitmap.height));
      toile.width = Math.max(1, Math.round(bitmap.width * ratio));
      toile.height = Math.max(1, Math.round(bitmap.height * ratio));
      toile.getContext('2d').drawImage(bitmap, 0, 0, toile.width, toile.height);
      const encoder = format => new Promise(resolve => toile.toBlob(resolve,format,.9));
      let blob = await encoder('image/webp');
      if (blob?.type !== 'image/webp') blob = await encoder('image/jpeg');
      if (blob && blob.size <= 2500000) return blob;
    }
    throw new Error('Image trop volumineuse. Essaie une photo plus petite.');
  } finally { bitmap.close(); }
}
async function partagerLot(lot) {
  const changements = lot.map(([id,d]) => ({
    id, revision: partages.get(id)?.revision || null, fiche: structuredClone(d.valide)
  }));
  const locales = new Map();
  for (const {fiche} of changements) {
    for (const v of [fiche.affiche_url,...(fiche.backdrops || [])]) {
      if (typeof v === 'string' && v.startsWith('local:')) locales.set(v,null);
    }
  }
  let numero = 0;
  for (const cle of locales.keys()) {
    $('share-info').textContent = 'Envoi de l’image ' + (++numero) + ' sur ' + locales.size + '…';
    const reponse = await requeteEquipe('image',await copieImage(cle));
    locales.set(cle,await reponse.text());
  }
  for (const {fiche} of changements) {
    fiche.affiche_url = locales.get(fiche.affiche_url) || fiche.affiche_url;
    fiche.backdrops = (fiche.backdrops || []).map(v => locales.get(v) || v);
  }
  if (!disponible || localStorage.getItem(stockage) !== versionLue) throw new Error('Un autre onglet a modifié ce brouillon. Recharge la page.');
  $('share-info').textContent = 'Partage avec l’équipe…';
  const resultat = await requeteEquipe('partages',JSON.stringify(changements));
  appliquerEquipe(await resultat.json());
}
