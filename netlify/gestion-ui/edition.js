'use strict';

const sections = {
  seance: 'Séance', film: 'Film', synopsis: 'Synopsis', affiche: 'Affiche',
  photos: 'Photos', liens: 'Liens', courts: 'Courts métrages'
};
const champsFilm = ['titre', 'titre_original', 'duree_min', 'annee', 'genres', 'realisateur',
  'acteurs_principaux', 'pays', 'recompenses', 'synopsis', 'affiche_url', 'backdrops', 'trailer_url',
  'allocine_url', 'imdb_id', 'tmdb_id'];
let rubrique = 'seance';
let cible = 'date';
const etroit = matchMedia('(max-width: 1140px)');

function proches(s) {
  return programme.filter(x => x._id !== s._id && film(s) === film(x));
}
function zoneEditable(noeud, section, champ = '') {
  noeud.dataset.zone = section;
  noeud.dataset.champ = champ;
  noeud.title = 'Modifier · ' + sections[section];
  if (noeud.tagName !== 'BUTTON') {
    noeud.setAttribute('role', 'button');
    noeud.tabIndex = 0;
    noeud.onclick = () => ouvrirSection(section, champ);
    noeud.onkeydown = e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); noeud.click(); }
    };
  }
  return noeud;
}
function surligner() {
  const zones = [...$('detail').querySelectorAll('[data-zone]')];
  for (const z of zones) z.classList.remove('picked');
  const choix = zones.filter(z => z.dataset.zone === rubrique);
  (choix.find(z => z.dataset.champ === cible) || choix[0])?.classList.add('picked');
}
function mode(actif) {
  edition = actif;
  document.body.classList.toggle('editing', actif);
  $('read').setAttribute('aria-pressed', String(!actif));
  $('edit').setAttribute('aria-pressed', String(actif));
  document.body.classList.remove('panel-open');
  rubrique = 'seance';
  cible = 'date';
  if (selection) afficherFiche(selection, true);
  panneau();
}
$('read').onclick = () => mode(false);
$('edit').onclick = () => {
  mode(true);
  if (!telephone.matches || document.body.classList.contains('reading')) ouvrirSection('seance');
};
$('close-editor').onclick = () => document.body.classList.remove('panel-open');
$('resume').onclick = () => ouvrirSection(rubrique);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !document.querySelector('dialog[open]')) $('close-editor').click();
});
function ouvrirSection(nom, champ = '') {
  if (!selection || !edition) return;
  rubrique = nom;
  cible = champ;
  document.body.classList.add('panel-open');
  panneau();
  const controle = champ && $('fields').querySelector('[name="' + champ + '"]');
  if (controle) {
    controle.focus({ preventScroll: true });
    controle.scrollIntoView({ block: 'nearest' });
  }
}
function panneau() {
  const visible = edition && !!selection;
  $('editor').hidden = !visible;
  $('resume').hidden = !visible;
  if (!visible) {
    document.body.classList.remove('panel-open');
    return;
  }
  $('sections').replaceChildren();
  for (const [nom, label] of Object.entries(sections)) {
    const b = bouton('', label, () => {
      ouvrirSection(nom);
      $('detail').querySelector('.picked')?.scrollIntoView({ block: 'nearest' });
    });
    b.setAttribute('aria-pressed', String(rubrique === nom));
    $('sections').append(b);
  }
  const zone = $('fields');
  zone.replaceChildren();
  if (sourceModifiee(selection)) zone.append(element('p','caution','La séance du site a changé ou a disparu. Vérifie ta copie avant de la valider.'));
  const d = dossier(selection);
  if (conflitEquipe(selection._id)) zone.append(element('p','caution','Une nouvelle version a été partagée. Annule tes modifications pour la retrouver ou vérifie ton brouillon avant de le partager.'));
  if (rubrique === 'seance') champsSeance();
  if (rubrique === 'film') ficheFilm();
  if (rubrique === 'synopsis') champ('synopsis', 'Synopsis', 'textarea', 15);
  if (rubrique === 'affiche' || rubrique === 'photos') medias(rubrique === 'affiche');
  if (rubrique === 'liens') {
    champ('trailer_url', 'Bande-annonce', 'url');
    champ('allocine_url', 'Fiche AlloCiné', 'url');
    champ('tmdb_id', 'Identifiant TMDB');
    champ('imdb_id', 'Identifiant IMDb');
  }
  if (rubrique === 'courts') avantProgramme();
  if (d.original && d.valide && !d.brouillon) {
    zone.append(bouton('reset-site', 'Reprendre la version automatique', () => abandonner(true)));
  }
  zone.scrollTop = 0;
  etatEdition();
  surligner();
}
function etatEdition() {
  if (!selection || !edition) return;
  const d = dossier(selection);
  $('state').textContent = etatFiche(d);
  $('state').className = d.brouillon ? 'draft' : d.valide ? 'saved' : '';
  $('autosave').textContent = d.brouillon ? 'Brouillon personnel enregistré sur ce navigateur' :
    d.revision ? etatFiche(d) === 'Publiée' ? 'Cette version est en ligne' : 'Les modifications restent privées jusqu’à la publication' : 'Les brouillons restent personnels';
  $('cancel').hidden = !d.brouillon || !(d.original || d.valide || partages.has(selection._id));
  $('problem').hidden = true;
}
function modifier(patch) {
  const { _id, ...valeurs } = selection;
  const d = dossier(selection);
  const brouillon = { ...valeurs, ...patch };
  if (!enregistrer([[_id, { ...d, ancien:false, brouillon }]])) return;
  recomposer(_id, true);
  if (patch.date || patch.heure) montrerLigne();
}
function controle(nom, label, type, valeur, action, lignes = 3) {
  const l = element('label', 'field', label);
  const c = element(type === 'textarea' ? 'textarea' : 'input');
  if (type !== 'textarea') c.type = type;
  else c.rows = lignes;
  c.name = nom;
  c.value = valeur ?? '';
  if (type === 'url') c.placeholder = 'https://…';
  c.onfocus = () => { cible = nom; surligner(); };
  c.oninput = () => action(c.value);
  l.append(c);
  return l;
}
function champ(nom, label, type = 'text', lignes = 3, parent = $('fields')) {
  const l = controle(nom, label, type, selection[nom], v => modifier({ [nom]: v }), lignes);
  parent.append(l);
  return l.lastChild;
}
function champsSeance() {
  const ligne = element('div', 'pair');
  const date = champ('date', 'Jour de projection', 'date', 0, ligne);
  const heure = champ('heure', 'Horaire', 'time', 0, ligne);
  date.min = today();
  for (const c of [date, heure]) {
    c.required = true;
    c.oninput = () => {
      if (c.validity.valid && c.value && c.value.length === (c === date ? 10 : 5)) modifier({ [c.name]: c.value, datetime_local: '' });
    };
    c.onblur = () => {
      if (!c.validity.valid) {
        c.value = selection[c.name];
        probleme('Indique un jour à partir d’aujourd’hui et un horaire complet.');
      }
    };
  }
  $('fields').append(ligne);
  const langues = element('div', 'versions');
  for (const v of new Set(['VF', 'VO', 'VOST', selection.version].filter(Boolean))) {
    const b = bouton('', v, () => {
      if (selection.version === v) return;
      modifier({ version: v });
      for (const el of langues.children) el.setAttribute('aria-pressed', String(el === b));
    });
    b.setAttribute('aria-pressed', String(v === selection.version));
    langues.append(b);
  }
  $('fields').append(element('p', 'caption', 'Version'), langues);
  champ('tarif', 'Tarif');
  champ('categorie', 'Catégorie');
  const l = element('label','child','Jeune public');
  const coche = element('input');
  coche.type = 'checkbox';
  const categorie = $('fields').querySelector('[name=categorie]');
  const maj = () => { coche.checked = /jeune public/i.test(categorie.value); };
  categorie.addEventListener('input', maj);
  maj();
  coche.onchange = () => {
    const base = categorie.value.replace(/(?:\s*[,–-]\s*)?jeune public/i, '').replace(/^\s*[,–-]\s*/, '').trim();
    categorie.value = [base, coche.checked && 'Jeune Public'].filter(Boolean).join(', ');
    modifier({ categorie: categorie.value });
  };
  l.prepend(coche);
  $('fields').append(l);
  champ('age_min', 'Âge conseillé');
  champ('commentaire', 'Commentaire de séance', 'textarea');
}
function ficheFilm() {
  const d = dossier(selection);
  if (!d.original && !d.valide) {
    const copies = [...new Map(programme.filter(s => s !== selection && s.titre && !dossier(s).brouillon)
      .map(s => [film(s), s])).values()].sort((a,b) => a.titre.localeCompare(b.titre,'fr'));
    if (copies.length) {
      const liste = element('select');
      liste.setAttribute('aria-label', 'Reprendre la fiche d’un film');
      liste.add(new Option('Reprendre un film du programme…', ''));
      copies.forEach((s,i) => liste.add(new Option(s.titre, i)));
      liste.onchange = () => {
        if (!liste.value) return;
        const modele = copies[liste.value];
        liste.value = '';
        const copier = () => {
          modifier(Object.fromEntries(champsFilm.map(k => [k, modele[k] ?? (k === 'backdrops' ? [] : '')])));
          panneau();
        };
        if (champsFilm.some(k => texte(selection[k]))) question('Remplacer la fiche ?', 'Les informations du film seront remplacées par celles de « ' + modele.titre + ' ». Le jour, l’heure et le tarif restent les mêmes.', [['Reprendre cette fiche', copier]]);
        else copier();
      };
      $('fields').append(liste);
    }
  }
  champ('titre', 'Titre du film');
  champ('titre_original', 'Titre original');
  const ligne = element('div','pair');
  $('fields').append(ligne);
  champ('duree_min', 'Durée (min)', 'number', 0, ligne).min = '1';
  champ('annee', 'Sortie', 'text', 0, ligne).placeholder = 'AAAA-MM-JJ';
  champ('genres', 'Genres');
  champ('realisateur', 'Réalisation');
  champ('acteurs_principaux', 'Avec', 'textarea');
  champ('pays', 'Pays');
  champ('recompenses', 'Récompenses', 'textarea');
}
function avantProgramme() {
  const valeurs = structuredClone(courts(selection));
  valeurs.forEach((cm, i) => {
    const bloc = element('section', 'short');
    bloc.append(element('h3', '', 'Court métrage ' + (i+1)));
    for (const [k, label] of Object.entries({ code: 'Code', titre: 'Titre', genre: 'Genre', duree: 'Durée', credit: 'Crédit', texte: 'Texte affiché' })) {
      bloc.append(controle(k, label, k === 'texte' ? 'textarea' : 'text', cm[k], v => {
        cm[k] = v;
        if (k !== 'texte' && k !== 'code') {
          cm.texte = [cm.titre, cm.genre, cm.duree, cm.credit].filter(Boolean).join(' - ');
          bloc.querySelector('textarea').value = cm.texte;
        }
        modifier({ courts_metrages: valeurs });
      }));
    }
    bloc.append(bouton('danger', 'Retirer ce court métrage', () => {
      valeurs.splice(i, 1);
      modifier({ courts_metrages: valeurs });
      panneau();
    }));
    $('fields').append(bloc);
  });
  $('fields').append(bouton('button', '+ Ajouter un court métrage', () => {
    modifier({ courts_metrages: [...valeurs, {}] });
    panneau();
    $('fields').querySelector('.short:last-of-type [name=titre]').focus();
  }));
}

function medias(affiche) {
  const s = selection;
  const champ = affiche ? 'affiche_url' : 'backdrops';
  const valeurs = affiche ? [s.affiche_url].filter(Boolean) : [...(s.backdrops || [])];
  const zone = $('fields');
  const alerte = element('p', 'input-error');
  alerte.setAttribute('role','alert');
  const changer = urls => {
    const scroll = zone.scrollTop;
    modifier({ [champ]: affiche ? (urls[0] || '') : urls });
    panneau();
    zone.scrollTop = scroll;
  };
  const ajouter = urls => changer(affiche ? urls : [...new Set([...valeurs, ...urls])]);
  async function charger(fichiers) {
    if (!fichiers.length) return;
    alerte.textContent = 'Import en cours…';
    try {
      const ids = await importer(affiche ? fichiers.slice(0,1) : fichiers);
      if (selection === s && zone.contains(alerte)) ajouter(ids);
    } catch (e) { alerte.textContent = e.message; }
  }
  const depot = element('label', 'drop');
  const entree = element('input');
  entree.type = 'file';
  entree.accept = 'image/jpeg,image/png,image/webp,image/avif';
  entree.multiple = !affiche;
  entree.onchange = () => charger([...entree.files]);
  depot.append(icone('photo'), element('strong','',affiche ? (valeurs.length ? 'Remplacer l’affiche' : 'Ajouter une affiche') : 'Ajouter des photos'),
    element('span', '', 'Glisse les fichiers ici ou clique pour choisir'), entree);
  depot.ondragover = e => { e.preventDefault(); depot.classList.add('over'); };
  depot.ondragleave = () => depot.classList.remove('over');
  depot.ondrop = e => {
    e.preventDefault();
    depot.classList.remove('over');
    charger([...e.dataTransfer.files]);
  };
  const ligne = element('div', 'url-add');
  const adresse = element('input');
  adresse.placeholder = 'Ou colle un lien https://…';
  adresse.setAttribute('aria-label', 'Adresse de l’image');
  const ajouterLien = () => {
    const url = urlPublique(adresse.value);
    if (!url || !/^https:\/\//i.test(adresse.value.trim())) {
      alerte.textContent = 'Utilise une adresse complète en https://';
      return;
    }
    if (valeurs.includes(url)) { alerte.textContent = 'Cette image est déjà dans la fiche.'; return; }
    ajouter([url]);
  };
  adresse.onkeydown = e => { if (e.key === 'Enter') ajouterLien(); };
  ligne.append(adresse, bouton('button', affiche && valeurs.length ? 'Remplacer' : 'Ajouter', ajouterLien));
  zone.append(depot, ligne, alerte);
  if (!affiche) zone.append(element('p','help', valeurs.length ? 'La première photo sert de fond à la fiche. Utilise les flèches pour changer l’ordre.' : 'Aucune photo pour ce film.'));
  const grille = element('div', affiche ? 'posters' : 'grid');
  valeurs.forEach((v, i) => {
    const carte = element('div', 'tile');
    const agrandir = bouton('thumb','', () => ouvrirGalerie(valeurs.map(urlPublique), s.titre || 'Brouillon', i));
    agrandir.append(image(urlPublique(v), 'thumbnail', affiche ? 'Affiche' : 'Photo ' + (i+1), true));
    const actions = element('div', 'tile-actions');
    const action = (nom, label, fn, disabled = false) => {
      const b = bouton('', '', fn);
      b.title = label;
      b.setAttribute('aria-label', label);
      b.disabled = disabled;
      b.append(icone(nom));
      actions.append(b);
    };
    if (!affiche) {
      const permuter = j => {
        [valeurs[i], valeurs[j]] = [valeurs[j], valeurs[i]];
        changer(valeurs);
      };
      action('next', 'Avancer la photo ' + (i+1), () => permuter(i-1), i === 0);
      actions.append(element('span','',String(i+1)));
      action('next', 'Reculer la photo ' + (i+1), () => permuter(i+1), i === valeurs.length - 1);
    }
    action('bin', affiche ? 'Retirer l’affiche' : 'Retirer la photo ' + (i+1), () => changer(valeurs.filter((_, n) => n !== i)));
    carte.append(agrandir, actions);
    grille.append(carte);
  });
  zone.append(grille);
}

function probleme(message) {
  $('problem').hidden = false;
  $('problem').textContent = message;
}
function conflit(s, liste = programme) {
  const minutes = x => Date.parse(x.date + 'T' + x.heure + ':00Z') / 60000;
  const debut = minutes(s);
  const fin = x => minutes(x) + Math.max(1, Number(x.duree_min) || 0);
  return liste.find(x => x._id !== s._id && debut < fin(x) && minutes(x) < fin(s));
}
// Une seule liste de contrôles pour l'affichage et la décision finale.
function controles(s, liste) {
  const etapes = [];
  function verifier(section, champ, label, erreur, facultatif = false) {
    etapes.push({ section, champ, texte: erreur || label, niveau: !erreur ? 'ok' : facultatif ? 'notice' : 'error' });
  }
  verifier('film', 'titre', 'Titre', !texte(s.titre) && 'Titre manquant');
  verifier('affiche', '', 'Affiche', !urlPublique(s.affiche_url) && 'Affiche manquante');
  const valide = CineSeances.valid(s) && s.date >= today();
  const autre = valide && conflit(s, liste);
  verifier('seance', 'date', 'Jour et horaire', !valide ? 'Jour ou horaire invalide' : autre &&
    'Chevauchement avec « ' + (autre.titre || 'Brouillon') + ' » le ' + dateFR(autre.date,true) + ' à ' + heure(autre));
  verifier('seance', '', 'Version · ' + s.version, !texte(s.version) && 'Version à choisir');
  verifier('synopsis', 'synopsis', 'Synopsis', !texte(s.synopsis) && 'Synopsis manquant');
  const absenceDuree = !texte(s.duree_min);
  verifier('film', 'duree_min', 'Durée · ' + duree(s.duree_min), absenceDuree ? 'Durée manquante' :
    !/^[1-9]\d*$/.test(s.duree_min) && 'Durée invalide', absenceDuree);
  const nombre = (s.backdrops || []).filter(urlPublique).length;
  verifier('photos', '', pluriel(nombre, 'photo'), !nombre && 'Aucune photo', true);
  const lienInvalide = v => !/^https:\/\//i.test(texte(v)) || !urlPublique(v);
  verifier('liens', 'trailer_url', 'Bande-annonce', !texte(s.trailer_url) ? 'Bande-annonce manquante' :
    lienInvalide(s.trailer_url) && 'Lien de la bande-annonce invalide', !texte(s.trailer_url));
  if (s.annee && !(/^\d{4}$/.test(s.annee) || CineSeances.valid({date:s.annee,heure:'00:00'}))) {
    verifier('film', 'annee', '', 'Année ou date de sortie invalide');
  }
  if (texte(s.allocine_url)) verifier('liens', 'allocine_url', 'Lien AlloCiné', lienInvalide(s.allocine_url) && 'Lien AlloCiné invalide');
  if (s.tmdb_id && !/^\d+$/.test(s.tmdb_id)) verifier('liens', 'tmdb_id', '', 'Identifiant TMDB invalide');
  if (s.imdb_id && !/^tt\d+$/.test(s.imdb_id)) verifier('liens', 'imdb_id', '', 'Identifiant IMDb invalide');
  if (courts(s).length) verifier('courts', '', 'Avant-programme', courts(s).some(c => !texte(c.titre) && !texte(c.texte)) && 'Court métrage à compléter');
  return etapes;
}
function question(titre, details, choix) {
  $('question').textContent = titre;
  const options = $('options');
  options.replaceChildren(element('p','',details));
  for (const [label, action, classe] of choix) {
    options.append(bouton('button ' + (classe || 'primary'), label, () => { $('confirm').close(); action(); }));
  }
  options.append(bouton('dismiss', 'Annuler', () => $('confirm').close()));
  $('confirm').showModal();
}
// Préparer la copie sans toucher aux brouillons. Le choix de portée est explicite et limité aux champs du film.
function preparerRelecture(s, etendre) {
  const d = dossier(s);
  const { _id, ...valeurs } = s;
  valeurs.titre = texte(s.titre);
  const origine = d.valide || d.original;
  const diff = origine ? champsFilm.filter(k => JSON.stringify(origine[k]) !== JSON.stringify(valeurs[k])) : [];
  const autres = diff.length ? proches(s) : [];
  const partage = autres.length > 0 && !autres.some(x => dossier(x).brouillon);
  const copies = new Map([[_id, valeurs]]);
  if (partage && etendre) {
    for (const x of autres) {
      const { _id: id, ...copie } = x;
      for (const k of diff) copie[k] = valeurs[k];
      copies.set(id, copie);
    }
  }
  const futur = programme.map(x => copies.has(x._id) ? { ...copies.get(x._id), _id: x._id } : x);
  const lot = [];
  const bilan = controles(s, futur);
  for (const x of futur) {
    if (!copies.has(x._id)) continue;
    if (x._id !== _id) {
      const erreur = controles(x, futur).find(c => c.niveau === 'error');
      if (erreur) bilan.push({ niveau: 'error', texte: dateFR(x.date,true) + ' à ' + heure(x) + ' · ' + erreur.texte });
    }
    lot.push([x._id, { ...dossier(x), valide: copies.get(x._id), brouillon: null }]);
  }
  return { lot, bilan, partage, autres };
}

function relire(id) {
  const s = programme.find(x => x._id === id);
  const brouillon = dossiers.get(id)?.brouillon;
  if (!s || !brouillon || !disponible) return;
  const fenetre = $('review');
  let envoi = false;
  $('share-info').textContent = messagePartage;
  $('share-info').classList.remove('echec');
  $('replace-team').checked = false;
  $('replace-team').onchange = bilan;
  fenetre.oncancel = e => { if (envoi) e.preventDefault(); };
  const meme = selection?._id === id && edition;
  const sectionInitiale = meme ? rubrique : 'seance';
  const champInitial = meme ? cible : '';
  $('proof').replaceChildren(...composerFiche(s, true));
  const affiche = $('proof').querySelector('img.cover');
  function reprendre(section, champ) {
    fenetre.close();
    if (!programme.some(x => x._id === id)) return;
    recomposer(id);
    mode(true);
    voirFiche();
    montrerLigne();
    ouvrirSection(section, champ);
    $('detail').querySelector('.picked')?.scrollIntoView({ block: 'nearest' });
  }
  function bilan() {
    if (envoi) return;
    // Une actualisation ou le passage à minuit peut avoir changé la liste depuis l'ouverture.
    if (!disponible || !programme.includes(s) || dossiers.get(id)?.brouillon !== brouillon) {
      $('validate').disabled = true;
      $('review-alert').hidden = false;
      $('review-alert').textContent = 'Le programme a changé. Ferme cette fenêtre et vérifie à nouveau le brouillon.';
      return;
    }
    const { lot, bilan: points, partage, autres } = preparerRelecture(s, $('extend').checked);
    const attente = affiche && !affiche.complete;
    if (affiche && !affiche.naturalWidth) {
      const point = points.find(c => c.section === 'affiche');
      point.texte = attente ? 'Chargement de l’affiche…' : 'Affiche illisible';
      point.niveau = attente ? 'pending' : 'error';
    }
    const erreurs = points.filter(c => c.niveau === 'error');
    const avis = points.filter(c => c.niveau === 'notice');
    $('review-status').textContent = erreurs.length ? pluriel(erreurs.length, 'point') + ' à corriger' :
      attente ? 'Vérification en cours…' : avis.length ? 'Fiche prête à valider' : 'Fiche complète';
    $('checklist').replaceChildren();
    for (const point of points) {
      const li = element('li', point.niveau);
      const ligne = point.section ? bouton('', '', () => reprendre(point.section, point.champ)) : element('div');
      const symbole = element('span', 'indicator', point.niveau === 'ok' ? '' : '!');
      if (point.niveau === 'ok') symbole.append(icone('check'));
      symbole.setAttribute('aria-hidden', 'true');
      ligne.append(symbole, element('span', '', point.texte));
      if (point.niveau === 'notice' || point.niveau === 'error') ligne.append(element('small', '', point.niveau === 'error' ? 'À corriger' : 'Facultatif'));
      if (point.section) {
        ligne.title = 'Modifier · ' + sections[point.section];
        ligne.append(icone('next'));
      }
      li.append(ligne);
      $('checklist').append(li);
    }
    $('scope').hidden = !partage;
    if (partage) {
      $('scope-label').textContent = 'Étendre les corrections du film aux ' + (autres.length + 1) + ' séances';
      $('scope-detail').textContent = (autres.length === 1 ? 'Autre séance · ' : 'Autres séances · ') + autres.map(x => dateFR(x.date,true) + ' à ' + heure(x)).join(', ') +
        '. Chaque séance garde son horaire, sa version et son tarif.';
    }
    $('concurrent').hidden = !conflitEquipe(id);
    $('review-alert').hidden = equipeLue && !sourceModifiee(s);
    $('review-alert').textContent = equipeLue ? 'La séance du site a changé ou a disparu. Vérifie que cette copie est à jour.' :
      'Ferme cette fenêtre et clique sur Actualiser pour récupérer les dernières validations de l’équipe.';
    $('continue').onclick = () => {
      const correction = erreurs.find(c => c.section);
      if (correction) reprendre(correction.section, correction.champ);
      else reprendre(sectionInitiale, champInitial);
    };
    $('validate').disabled = erreurs.length > 0 || !!attente || !equipeLue || (conflitEquipe(id) && !$('replace-team').checked);
    return $('validate').disabled ? null : lot;
  }

  if (affiche && !affiche.complete) {
    const cadre = affiche.parentNode;
    const actualiserAffiche = () => {
      if (fenetre.open && $('proof').contains(cadre)) bilan();
    };
    affiche.addEventListener('load', actualiserAffiche, { once: true });
    affiche.addEventListener('error', actualiserAffiche, { once: true });
  }
  $('extend').checked = false;
  $('extend').onchange = bilan;
  $('validate').onclick = async () => {
    const lot = bilan();
    if (!lot) return;
    const bloquer = actif => {
      envoi = actif;
      fenetre.querySelector('.review-body').inert = actif;
      for (const b of [$('validate'),$('continue'),fenetre.querySelector('.round')]) b.disabled = actif;
    };
    bloquer(true);
    $('share-info').classList.remove('echec');
    try {
      await partagerLot(lot);
    } catch (e) {
      bloquer(false);
      bilan();
      $('share-info').textContent = e.message;
      $('share-info').classList.add('echec');
      return;
    }
    bloquer(false);
    fenetre.close();
    const nettoye = enregistrer(lot.map(([cle]) => [cle,null]));
    recomposer(id);
    montrerLigne();
    if (etroit.matches) document.body.classList.remove('panel-open');
    $('source').textContent = lot.length > 1 ? 'Séances partagées' : 'Partagée avec l’équipe';
    if (!nettoye) {
      $('warning').textContent = 'Partage effectué. Un brouillon est resté sur ce navigateur. Recharge la page pour le vérifier.';
      $('warning').hidden = false;
    }
    $('list').querySelector('.session[aria-current=true]')?.focus({ preventScroll: true });
  };
  bilan();
  fenetre.showModal();
  fenetre.scrollTop = 0;
  for (const partie of fenetre.querySelectorAll('.review-body, #proof, .checks')) partie.scrollTop = 0;
}
function terminer(lot, id) {
  if (!enregistrer(lot)) return;
  recomposer(id);
  montrerLigne();
  if (etroit.matches) document.body.classList.remove('panel-open');
}
function abandonner(siteSeulement) {
  const s = selection;
  const d = dossier(s);
  if (siteSeulement && partages.has(s._id)) {
    const original = site.get(s._id);
    if (!original) return probleme('Séance introuvable sur le site.');
    question('Reprendre la fiche automatique ?', 'La fiche initiale servira de brouillon personnel. L’équipe garde sa version jusqu’à ta prochaine validation.',
      [['Créer le brouillon', () => terminer([[s._id, { ...d, brouillon:original }]],s._id)]]);
    return;
  }
  if (partages.has(s._id) && d.brouillon) {
    question('Annuler les modifications ?', 'Tu retrouveras la version partagée par l’équipe lors de ta dernière actualisation.',
      [['Reprendre la version partagée', () => terminer([[s._id,null]],s._id)]]);
    return;
  }
  const retirer = siteSeulement || !d.valide;
  question(siteSeulement ? 'Reprendre la fiche du site ?' : 'Annuler les modifications ?',
    retirer ? 'Les changements locaux de cette séance seront retirés.' : 'Tu retrouveras la dernière version validée ici.',
    [['Confirmer', () => terminer([[s._id, retirer ? null : { ...d, brouillon: null }]], s._id)]]);
}
$('cancel').onclick = () => abandonner(false);
function corbeille() {
  const date = today();
  return [...dossiers].filter(([,d]) => d.retire && contenu(d).date >= date);
}
$('remove').onclick = () => {
  const s = selection;
  const tout = [s, ...proches(s)];
  const retirer = lot => {
    if (!enregistrer(lot.map(x => [x._id, { ...dossier(x), retire: true }]))) return;
    document.body.classList.remove('panel-open');
    const i = programme.indexOf(s);
    recomposer((programme[i+1] || programme[i-1])?._id);
    montrerLigne();
  };
  const choix = [['Retirer cette séance', () => retirer([s]), 'outline']];
  if (tout.length > 1) choix.push(['Retirer le film et ses ' + tout.length + ' séances', () => retirer(tout)]);
  question('Retirer de ta copie personnelle ?', (s.titre || 'Brouillon') + ' · ' + dateFR(s.date) + ' à ' + heure(s) +
    '. L’équipe garde cette séance. Tu pourras la restaurer dans ta corbeille.', choix);
};
$('trash').onclick = () => {
  const choix = corbeille().map(([id,d]) => {
    const s = contenu(d);
    return ['Restaurer · ' + (s.titre || 'Brouillon') + ' · ' + dateFR(s.date,true) + ' à ' + heure(s), () => {
      const autre = conflit({ ...s, _id:id });
      if (autre) {
        question('Créneau occupé', 'La séance sera restaurée en brouillon pour que tu puisses corriger son horaire.',
          [['Restaurer en brouillon', () => terminer([[id,{ ...d, retire:false, brouillon:s }]],id)]]);
      } else terminer([[id, d.brouillon || (d.valide && !d.revision) ? { ...d, retire:false } : null]],id);
    }, 'outline'];
  });
  question('Corbeille', 'Séances retirées de cette copie locale', choix);
};
$('add').onclick = () => {
  $('new-date').min = today();
  $('new-date').value = filtres.day || '';
  $('new-time').value = '';
  $('new-error').textContent = '';
  $('creation').showModal();
};
$('new-form').onsubmit = event => {
  event.preventDefault();
  const id = 'nouvelle-' + crypto.randomUUID();
  const nouveau = { date: $('new-date').value, heure: $('new-time').value, datetime_local: '', version: '', titre: '', courts_metrages: [], backdrops: [] };
  const autre = conflit(nouveau);
  if (autre) {
    $('new-error').textContent = 'Ce créneau est déjà occupé par « ' + (autre.titre || 'Brouillon') + ' » à ' + heure(autre) + '.';
    return;
  }
  if (!enregistrer([[id,{ original:null, brouillon:nouveau }]])) return;
  $('creation').close();
  effacer();
  recomposer(id);
  mode(true);
  voirFiche();
  montrerLigne();
  ouvrirSection('film', 'titre');
};
chargerLocal().then(actualiser);
