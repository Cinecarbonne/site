'use strict';

// Un dossier par séance touchée. La clé de départ reste fixe, même après déplacement.
const stockage = 'cinecarbonne.gestion.essai.' + document.body.dataset.espace;
let versionLue = null;
let dossiers = new Map();
let site = new Map();
let disponible = false;
const localURL = new Map();
const fichiersLocaux = new Map();
function memoriserImage(cle, fichier) {
  fichiersLocaux.set(cle, fichier);
  localURL.set(cle, URL.createObjectURL(fichier));
}
let baseImages;

function panneLocale(message) {
  disponible = false;
  document.getElementById('storage-error').textContent = message;
  document.getElementById('storage-error').hidden = false;
  for (const id of ['edit', 'add', 'validate', 'remove', 'cancel', 'trash']) document.getElementById(id).disabled = true;
  document.getElementById('fields').inert = true;
}
function conflitOnglet() {
  panneLocale('Une autre fenêtre a modifié la copie locale. Recharge la page pour retrouver sa dernière version.');
}
window.addEventListener('storage', e => {
  if (e.key === stockage || e.key === null) conflitOnglet();
});

// Les anciennes validations locales ne sont jamais envoyées sans une nouvelle confirmation.
function reprendreAncienneFiche(d) {
  if (!d.valide || d.brouillon || d.revision || d.retire) return d;
  return { ...d, brouillon: d.valide, valide: null, ancien: true };
}
function enregistrer(changements) {
  if (!disponible) return false;
  try {
    if (localStorage.getItem(stockage) !== versionLue) {
      conflitOnglet();
      return false;
    }
    const suivant = new Map(dossiers);
    for (const [id, fiche] of changements) {
      if (fiche) suivant.set(id, reprendreAncienneFiche(fiche));
      else suivant.delete(id);
    }
    const valeur = JSON.stringify([...suivant]);
    localStorage.setItem(stockage, valeur);
    versionLue = valeur;
    dossiers = suivant;
    return true;
  } catch {
    panneLocale('Enregistrement impossible sur ce navigateur. Les derniers changements n’ont pas été enregistrés.');
    return false;
  }
}
function dossier(s) {
  return dossiers.get(s._id) || partages.get(s._id) || { id:s._id, original: site.get(s._id) || null };
}
function contenu(d) {
  return d.brouillon || d.valide || d.original;
}
function programmeLocal() {
  const lignes = new Map(site);
  for (const [id, d] of partages) lignes.set(id, d.valide);
  for (const [id, d] of dossiers) {
    if (d.retire) lignes.delete(id);
    else lignes.set(id, contenu(d));
  }
  return window.CineSeances.upcoming([...lignes].map(([id, s]) => ({ ...s, _id: id })));
}
function sourceModifiee(s) {
  const d = dossiers.get(s._id) || partages.get(s._id);
  return d?.original && site.size && JSON.stringify(d.original) !== JSON.stringify(site.get(s._id));
}

// Les originaux restent locaux. Le partage envoie seulement une copie des images validées.
async function chargerLocal() {
  try {
    versionLue = localStorage.getItem(stockage);
    dossiers = new Map(JSON.parse(versionLue || '[]').map(([id,d]) => [id,reprendreAncienneFiche(d)]));
    baseImages = await new Promise((resolve, reject) => {
      const ouverture = indexedDB.open(stockage + '.photos', 1);
      ouverture.onupgradeneeded = () => ouverture.result.createObjectStore('images');
      ouverture.onsuccess = () => resolve(ouverture.result);
      ouverture.onerror = () => reject(ouverture.error);
    });
    const utilisees = new Set((versionLue || '').match(/local:[\da-f-]{36}/g) || []);
    await new Promise((resolve, reject) => {
      const tx = baseImages.transaction('images', 'readonly');
      const table = tx.objectStore('images');
      for (const cle of utilisees) {
        const image = table.get(cle);
        image.onsuccess = () => {
          if (image.result) memoriserImage(cle, image.result);
        };
      }
      tx.oncomplete = resolve;
      tx.onabort = reject;
    });
    disponible = true;
  } catch {
    panneLocale('Impossible d’ouvrir les brouillons locaux. Seule la consultation est disponible.');
  }
}
async function importer(fichiers) {
  for (const f of fichiers) {
    if (!/^image\/(jpeg|png|webp|avif)$/.test(f.type)) throw new Error('Choisis une image JPG, PNG, WebP ou AVIF.');
    if (f.size > 15 * 1024 * 1024) throw new Error('Chaque image doit peser au plus 15 Mo.');
    const apercu = await createImageBitmap(f).catch(() => null);
    if (!apercu) throw new Error('Une image est illisible. Vérifie le fichier choisi.');
    apercu.close();
  }
  const ids = fichiers.map(() => 'local:' + crypto.randomUUID());
  await new Promise((resolve, reject) => {
    const tx = baseImages.transaction('images', 'readwrite');
    fichiers.forEach((f, i) => tx.objectStore('images').put(f, ids[i]));
    tx.oncomplete = resolve;
    tx.onabort = () => reject(new Error('Espace insuffisant pour importer les photos.'));
  });
  ids.forEach((id, i) => memoriserImage(id, fichiers[i]));
  return ids;
}
