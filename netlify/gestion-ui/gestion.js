'use strict';

const $ = id => document.getElementById(id);
const telephone = matchMedia('(max-width: 820px)');
const { today, watchDayChange } = window.CineSeances;
const defaut = { day: '', version: '', young: false, drafts: false };
let filtres = { ...defaut };
let edition = false;
let programme = [];
let selection = null;
let derniereLecture = '';
let photos = [];
let indexPhoto = 0;

const texte = valeur => String(valeur ?? '').trim();
const normaliser = valeur => texte(valeur).toLowerCase().normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/œ/g, 'oe').replace(/[^\p{L}\d]+/gu, ' ').trim();
const pluriel = (nombre, nom) => nombre + ' ' + nom + (nombre > 1 ? 's' : '');
const heure = s => s.heure.replace(':', 'h');
const titreFilm = s => s.titre.replace(/ +:/g, '\u00a0:');
const duree = minutes => {
  const n = Number(minutes);
  if (!Number.isInteger(n) || n <= 0) return '';
  return n < 60 ? n + ' min' : Math.floor(n / 60) + ' h' + (n % 60 ? ' ' + String(n % 60).padStart(2, '0') : '');
};
function dateFR(date, courte = false) {
  const options = courte ? { weekday: 'short', day: 'numeric', month: 'short' } : { dateStyle: 'full' };
  const valeur = new Date(date + 'T12:00:00Z').toLocaleDateString('fr-FR', { ...options, timeZone: 'Europe/Paris' });
  return valeur[0].toUpperCase() + valeur.slice(1);
}
function film(s) {
  // Garder le lien avec les autres séances pendant la correction du titre ou du lien.
  s = dossiers.get(s._id)?.original || partages.get(s._id)?.original || s;
  if (!texte(s.titre)) return s._id;
  if (s.allocine_url) return texte(s.allocine_url).split(/[?#]/)[0];
  if (s.tmdb_id) return 'tmdb-' + s.tmdb_id;
  if (s.imdb_id) return 'imdb-' + s.imdb_id;
  return JSON.stringify([normaliser(s.titre), s.annee, s.realisateur]);
}
const cle = s => JSON.stringify([film(s), s.date, s.heure, s.version]);

// Le programme public ne fournit que du contenu, jamais du code ou du HTML.
function element(tag, classe = '', contenu = '') {
  const noeud = document.createElement(tag);
  if (classe) noeud.className = classe;
  if (contenu) noeud.textContent = contenu;
  return noeud;
}
function icone(nom) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  use.setAttribute('href', '#i-' + nom);
  svg.setAttribute('aria-hidden', 'true');
  svg.append(use);
  return svg;
}
function bouton(classe, label, action) {
  const b = element('button', classe, label);
  b.addEventListener('click', action);
  return b;
}
function urlPublique(valeur) {
  if (!texte(valeur)) return '';
  if (String(valeur).startsWith('local:')) return localURL.get(valeur) || '';
  try {
    const url = new URL(texte(valeur).replace(/\\u0026/g, '&'), 'https://cinecarbonne.fr/');
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch { /* Ressource absente ou inutilisable. */ }
  return '';
}
function lien(href, label, symbole) {
  const a = element('a', 'external', label);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.title = label + ' (nouvel onglet)';
  a.prepend(icone(symbole));
  return a;
}
function image(url, classe, alt, lazy = false) {
  const img = element('img', classe);
  img.alt = alt;
  img.loading = lazy ? 'lazy' : 'eager';
  img.addEventListener('error', () => {
    if (classe === 'still') img.remove();
    else img.replaceWith(element('span', classe + ' unavailable', classe === 'large' || classe === 'thumbnail' ? 'Image indisponible' : 'Sans affiche'));
  }, { once: true });
  if (url) img.src = url;
  else return element('span', classe + ' unavailable', 'Sans affiche');
  return img;
}

function resultats() {
  const mots = normaliser($('query').value).split(' ');
  return programme.filter(s => {
    if (filtres.drafts && !dossier(s).brouillon) return false;
    if (filtres.day && s.date !== filtres.day) return false;
    if (filtres.version && !(s.version || '').toUpperCase().startsWith(filtres.version)) return false;
    if (filtres.young && !normaliser(s.categorie).includes('jeune public')) return false;
    const chaine = normaliser([s.titre, s.titre_original, s.realisateur, s.acteurs_principaux,
      ...courts(s).map(cm => cm.titre)].join(' '));
    return mots.every(mot => chaine.includes(mot));
  });
}
function ligne(s) {
  const b = bouton('session', '', () => choisir(programme.find(x => x._id === s._id), b));
  b.dataset.id = s._id;
  b.dataset.date = s.date;
  b.setAttribute('aria-current', String(s === selection));
  const d = dossier(s);
  const etat = etatFiche(d);
  b.setAttribute('aria-label', [dateFR(s.date), heure(s), s.version, s.titre, etat].filter(Boolean).join(' · '));
  const quand = element('span', 'when');
  quand.append(element('strong', '', heure(s)));
  if (s.version) quand.append(element('span', 'version', s.version));
  const info = element('span', 'info');
  info.append(element('strong', '', titreFilm(s) || 'Brouillon'));
  const details = [s.realisateur, duree(s.duree_min).replaceAll(' ', '\u00a0')].filter(Boolean);
  if (details.length) info.append(element('span', '', details.join('  ·  ')));
  if ((d.valide || etat === 'Retirée du site') && !d.brouillon) info.append(element('small', etat === 'Retirée du site' ? 'draft' : 'saved', etat));
  if (sourceModifiee(s)) info.append(element('small', 'draft', 'Site modifié'));
  if (conflitEquipe(s._id)) info.append(element('small', 'draft', 'Équipe · nouvelle version'));
  let vignette = image(urlPublique(s.affiche_url), 'mini', '', true);
  if (!s.affiche_url) {
    vignette = element('span', 'mini missing');
    vignette.append(icone('empty'));
  }
  b.append(quand, vignette, info, icone('next'));
  if (!d.brouillon) return b;
  // Les deux actions ont leur propre bouton, y compris au clavier.
  const carte = element('div', 'draft-card');
  const bas = element('div', 'draft-actions');
  const verifier = bouton('review-draft', 'Vérifier le brouillon', () => relire(s._id));
  verifier.setAttribute('aria-haspopup', 'dialog');
  verifier.setAttribute('aria-label', ['Vérifier le brouillon', s.titre, dateFR(s.date), heure(s)].filter(Boolean).join(' · '));
  verifier.append(icone('next'));
  bas.append(element('small', 'draft', s.titre ? etat : 'À compléter'), verifier);
  carte.append(b, bas);
  return carte;
}
function effacer() {
  $('query').value = '';
  filtres = { ...defaut };
}
function afficherFiltres() {
  const dates = new Set(programme.map(s => s.date));
  if (!dates.has(filtres.day)) filtres.day = '';
  const menu = $('day');
  menu.replaceChildren(new Option('Tous les jours', ''));
  for (const date of dates) menu.add(new Option(dateFR(date, true), date));
  menu.value = filtres.day;
  menu.parentElement.classList.toggle('chosen', !!filtres.day);
  $('young').checked = filtres.young;
  for (const v of ['vo','vf']) $(v).setAttribute('aria-pressed', String(v.toUpperCase() === filtres.version));
  const nb = programme.filter(s => dossier(s).brouillon).length;
  if (!nb) filtres.drafts = false;
  $('drafts').hidden = !nb;
  $('drafts').textContent = pluriel(nb, 'brouillon');
  $('drafts').setAttribute('aria-pressed', String(filtres.drafts));
  const retires = corbeille().length;
  $('trash').hidden = !retires;
  $('trash').querySelector('span').textContent = retires;
  $('clear').hidden = !($('query').value || Object.values(filtres).some(Boolean));
}
function afficher(conserverPosition = false, saisie = false) {
  afficherFiltres();
  const seances = resultats();
  const films = new Set(seances.filter(s => texte(s.titre)).map(film));
  $('count').textContent = pluriel(seances.length, 'séance') + '  ·  ' + pluriel(films.size, 'film');
  const liste = $('list');
  const position = conserverPosition ? liste.scrollTop : 0;
  const date = today();
  if (!seances.includes(selection) || !conserverPosition) selection = seances[0] || null;
  const lignes = liste.querySelectorAll('.session');
  // Ne pas recharger les autres affiches à chaque caractère saisi.
  if (saisie && selection && lignes.length === seances.length &&
      seances.every((s, i) => s._id === lignes[i].dataset.id && s.date === lignes[i].dataset.date)) {
    const active = liste.querySelector('.session[aria-current=true]');
    const carte = active.closest('.draft-card');
    (carte || active).replaceWith(ligne(selection));
    if (!carte) montrerLigne();
    afficherFiche(selection, true);
    etatEdition();
    return;
  }
  const contenu = document.createDocumentFragment();
  let precedent;
  for (const s of seances) {
    if (s.date !== precedent) {
      const titre = element('h2', 'day', dateFR(s.date));
      if (s.date === date) titre.append(element('span', '', 'Aujourd’hui'));
      contenu.append(titre);
      precedent = s.date;
    }
    contenu.append(ligne(s));
  }
  if (!selection) {
    const message = element('div', 'empty', programme.length ? 'Aucune séance ne correspond à la recherche.' : 'Aucune séance à venir.');
    if (programme.length) message.append(bouton('button', 'Effacer la recherche et les filtres', () => {
      effacer();
      afficher();
      $('query').focus();
    }));
    contenu.append(message);
    if (telephone.matches) retourListe();
  }
  liste.replaceChildren(contenu);
  liste.scrollTop = position;
  $('preview').hidden = !selection;
  if (selection) afficherFiche(selection, saisie);
  else $('detail').replaceChildren();
  if (!saisie) panneau();
  else etatEdition();
}
function recomposer(id, saisie = false) {
  programme = programmeLocal();
  selection = programme.find(s => s._id === id);
  if (selection && !resultats().includes(selection)) effacer();
  afficher(true, saisie);
}
function montrerLigne() {
  const active = $('list').querySelector('.session[aria-current=true]');
  (active?.closest('.draft-card') || active)?.scrollIntoView({ block: 'nearest' });
}
function voirFiche() {
  if (telephone.matches && !document.body.classList.contains('reading')) {
    if (!history.state?.fiche) history.pushState({ fiche: true }, '', '#fiche');
    document.body.classList.add('reading');
  }
}
function choisir(s, b) {
  selection = s;
  $('list').querySelector('[aria-current=true]')?.setAttribute('aria-current', 'false');
  b.setAttribute('aria-current', 'true');
  rubrique = 'seance';
  afficherFiche(s);
  voirFiche();
  panneau();
  if (telephone.matches || b.matches(':focus-visible')) $('detail').focus({ preventScroll: true });
}
function retourListe() {
  if (!document.body.classList.contains('reading')) return;
  document.body.classList.remove('reading', 'panel-open');
  const b = $('list').querySelector('[aria-current=true]');
  b?.focus({ preventScroll: true });
  montrerLigne();
}

function enteteFilm(s, modifiable, zone) {
  const bloc = element('div', 'hero');
  const affiche = urlPublique(s.affiche_url);
  const galerie = Array.isArray(s.backdrops) ? [...new Set(s.backdrops.map(urlPublique).filter(Boolean))] : [];
  if (galerie.length) bloc.append(image(galerie[0], 'still', ''));
  else if (affiche) {
    const fond = image(affiche, 'still', '');
    fond.classList.add('blur');
    bloc.append(fond);
  }
  if (affiche || modifiable) {
    const poster = bouton('poster', '', () => modifiable ? ouvrirSection('affiche') : ouvrirGalerie([affiche], 'Affiche · ' + s.titre));
    poster.setAttribute('aria-label', modifiable ? 'Modifier l’affiche' : 'Agrandir l’affiche de ' + s.titre);
    poster.append(affiche ? image(affiche, 'cover', 'Affiche') : element('span','cover missing','+ Affiche'));
    bloc.append(zone(poster, 'affiche'));
  }
  const resume = element('div', 'summary');
  const titre = element('h2', '', titreFilm(s) || 'Brouillon');
  const meta = [texte(s.annee).slice(0, 4), duree(s.duree_min), s.genres].filter(Boolean);
  resume.append(zone(titre, 'film', 'titre'));
  if (meta.length || modifiable) resume.append(zone(element('p', '', meta.join('  ·  ') || 'Année, durée et genres'), 'film', 'duree_min'));
  const medias = element('div', 'media');
  const bande = urlPublique(s.trailer_url);
  if (modifiable) {
    const video = bouton('external', 'Bande-annonce', () => ouvrirSection('liens', 'trailer_url'));
    video.prepend(icone('play'));
    medias.append(zone(video, 'liens', 'trailer_url'));
  } else if (bande) medias.append(lien(bande, 'Bande-annonce', 'play'));
  if (galerie.length || modifiable) {
    const voir = bouton('external', galerie.length ? pluriel(galerie.length, 'photo') : 'Ajouter des photos',
      () => modifiable ? ouvrirSection('photos') : ouvrirGalerie(galerie, s.titre));
    voir.prepend(icone('photo'));
    medias.append(zone(voir, 'photos'));
  }
  if (medias.childElementCount) resume.append(medias);
  bloc.append(resume);
  return bloc;
}

function courts(s) {
  return Array.isArray(s.courts_metrages) ? s.courts_metrages.filter(Boolean) : [];
}
function composerFiche(s, relecture = false) {
  const modifiable = edition && !relecture;
  const zone = modifiable ? zoneEditable : noeud => noeud;
  const corps = element('div', 'body');
  const projection = element('section', 'showing');
  const titre = element('h3', 'slot');
  const jour = element('span', 'date', dateFR(s.date));
  jour.prepend(icone('date'));
  const horaire = element('strong', '', heure(s));
  if (s.version) horaire.append(element('span', 'version', s.version));
  titre.append(jour, horaire);
  projection.append(zone(titre, 'seance', 'date'));
  const age = texte(s.age_min);
  const indications = [s.categorie, age && (/^\d+$/.test(age) ? 'Dès ' + age + ' ans' : age), s.tarif].filter(Boolean);
  if (indications.length || modifiable) projection.append(zone(element('p', 'conditions', indications.join('  ·  ') || 'Catégorie, âge et tarif'), 'seance', 'categorie'));
  if (s.commentaire) projection.append(zone(element('p', 'note', s.commentaire), 'seance', 'commentaire'));
  for (const cm of courts(s)) {
    const details = cm.texte || [cm.titre, cm.genre, cm.duree, cm.credit].filter(Boolean).join(' · ');
    projection.append(zone(element('p', 'note', 'En avant-programme — ' + details), 'courts'));
  }
  const autres = relecture ? [] : proches(s);
  if (autres.length) {
    const groupe = element('div', 'other');
    groupe.append(element('span', '', autres.length > 1 ? 'Autres séances' : 'Autre séance'));
    for (const autre of autres) {
      groupe.append(bouton('', [dateFR(autre.date, true), heure(autre), autre.version].filter(Boolean).join(' · '), () => {
        if (!resultats().includes(autre)) effacer();
        selection = autre;
        rubrique = 'seance';
        afficher(true);
        montrerLigne();
        $('detail').focus({ preventScroll: true });
      }));
    }
    projection.append(groupe);
  }
  corps.append(projection);
  const synopsis = element('section', 'story');
  synopsis.append(element('h3', '', 'Synopsis'), element('p', 'synopsis', s.synopsis || 'Synopsis non renseigné.'));
  corps.append(zone(synopsis, 'synopsis', 'synopsis'));
  const infos = element('dl');
  const champs = { realisateur: 'Réalisation', acteurs_principaux: 'Avec', titre_original: 'Titre original',
    pays: 'Pays', annee: 'Sortie', recompenses: 'Récompenses' };
  for (const [champ, label] of Object.entries(champs)) {
    const valeur = champ === 'annee' && CineSeances.valid({ date: s.annee, heure: '00:00' }) ? dateFR(s.annee) : s[champ];
    if (texte(valeur)) infos.append(element('dt', '', label), zone(element('dd', '', valeur), 'film', champ));
  }
  const sources = element('div', 'links');
  const allocine = urlPublique(s.allocine_url);
  if (modifiable) {
    const liens = bouton('', 'AlloCiné et autres liens', () => ouvrirSection('liens', 'allocine_url'));
    liens.prepend(icone('link'));
    sources.append(zone(liens, 'liens', 'allocine_url'));
  } else {
    if (allocine) sources.append(lien(allocine, 'AlloCiné', 'link'));
    if (/^\d+$/.test(s.tmdb_id)) sources.append(lien('https://www.themoviedb.org/movie/' + s.tmdb_id, 'TMDB', 'link'));
    if (/^tt\d+$/.test(s.imdb_id)) sources.append(lien('https://www.imdb.com/title/' + s.imdb_id, 'IMDb', 'link'));
  }
  if (infos.childElementCount || modifiable) corps.append(zone(element('h3', '', 'Fiche technique'), 'film', 'realisateur'), infos);
  if (sources.childElementCount) corps.append(sources);
  return [enteteFilm(s, modifiable, zone), corps];
}
function afficherFiche(s, garder = false) {
  const scroll = garder ? $('detail').scrollTop : 0;
  $('detail').replaceChildren(...composerFiche(s));
  $('detail').setAttribute('aria-label', s.titre + ' · ' + dateFR(s.date) + ' · ' + heure(s));
  $('detail').scrollTop = scroll;
  surligner();
}

function photo(delta) {
  indexPhoto = (indexPhoto + delta + photos.length) % photos.length;
  $('frame').replaceChildren(image(photos[indexPhoto], 'large', $('caption').textContent + ' · ' + (indexPhoto + 1)));
  $('position').textContent = (indexPhoto + 1) + ' / ' + photos.length;
}
function ouvrirGalerie(images, titre, index = 0) {
  photos = images;
  indexPhoto = index;
  $('caption').textContent = titre;
  $('gallery').querySelector('.controls').hidden = photos.length < 2;
  photo(0);
  $('gallery').showModal();
}
$('prev').onclick = () => photo(-1);
$('next').onclick = () => photo(1);
$('gallery').onkeydown = event => {
  if (event.key === 'ArrowLeft') photo(-1);
  if (event.key === 'ArrowRight') photo(1);
};
for (const dialogue of document.querySelectorAll('dialog')) {
  dialogue.querySelector('.round').onclick = () => dialogue.close();
}

$('day').onchange = () => { filtres.day = $('day').value; afficher(); };
for (const v of ['vo','vf']) $(v).onclick = () => {
  filtres.version = filtres.version === v.toUpperCase() ? '' : v.toUpperCase();
  afficher();
};
$('young').onchange = () => { filtres.young = $('young').checked; afficher(); };
$('drafts').onclick = () => { const actif = filtres.drafts; effacer(); filtres.drafts = !actif; afficher(); };
$('clear').onclick = () => { effacer(); afficher(); };
$('query').oninput = () => afficher();
const compact = matchMedia('(max-width: 470px), (min-width: 821px) and (max-width: 1150px)');
function indicationRecherche() {
  $('query').placeholder = compact.matches ? 'Titre ou nom…' : 'Rechercher un film, une personne…';
}
compact.addEventListener('change', indicationRecherche);
indicationRecherche();
$('return').onclick = () => history.state?.fiche ? history.back() : retourListe();
window.onpopstate = () => {
  if (history.state?.fiche && selection && telephone.matches) document.body.classList.add('reading');
  else retourListe();
};
if (location.hash === '#fiche') history.replaceState(null, '', location.pathname);

async function actualiser() {
  equipeLue = false;
  $('ouvrir-publication').disabled = true;
  $('refresh').disabled = true;
  $('source').textContent = 'Lecture en cours…';
  $('source').className = '';
  try {
    const [etat, equipe] = await Promise.all([
      requeteEquipe('publication').then(r => r.json()),
      requeteEquipe('partages').then(r => r.json()).catch(() => null)
    ]);
    const donnees = etat.source;
    if (!Array.isArray(donnees) || donnees.some(s => !CineSeances.valid(s) || typeof s.titre !== 'string' || !s.titre.trim())) {
      throw new Error('Programme invalide');
    }
    site = new Map(donnees.map(s => [cle(s), s]));
    actualiserDiffusion(etat);
    derniereLecture = new Date().toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });
    if (equipe) appliquerEquipe(equipe);
    $('source').textContent = (equipeLue ? 'Équipe à jour à ' : 'Programme lu à ') + derniereLecture;
    $('source').className = 'online';
    $('warning').hidden = equipeLue;
    if (!equipeLue) $('warning').textContent = 'Partage indisponible. Tes brouillons restent ici. Clique sur Actualiser avant de valider.';
  } catch {
    $('source').textContent = 'Lecture impossible';
    $('warning').textContent = 'Programme en ligne indisponible. ' + (derniereLecture ?
      'Dernière lecture conservée à ' + derniereLecture + '.' : 'Vérifie ta connexion puis clique sur Actualiser.');
    $('warning').hidden = false;
  } finally {
    $('refresh').disabled = false;
    $('ouvrir-publication').disabled = !equipeLue;
  }
  $('edit').disabled = $('add').disabled = !disponible;
  recomposer(selection?._id);
}
$('refresh').onclick = actualiser;
watchDayChange(() => recomposer(selection?._id));
