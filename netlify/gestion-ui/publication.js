'use strict';

let diffusion = null;
let enLigne = new Map();

function actualiserDiffusion(etat) {
  diffusion = etat;
  enLigne = new Map(etat.actifs.map(c => [c.id,c]));
  $('ouvrir-publication').hidden = !etat.droit;
  compterPublications();
}
function aPublier() {
  return [...partages.values()].filter(d => d.valide.date >= today() &&
    !enLigne.get(d.id)?.retire && enLigne.get(d.id)?.revision !== d.revision);
}
function compterPublications() {
  const n = aPublier().length;
  $('nb-publication').hidden = !n;
  $('nb-publication').textContent = String(n);
}

(() => {
  const boite = $('publication'), lignes = $('pub-lignes'), choix = $('pub-choix');
  const suite = $('pub-suite'), retour = $('pub-retour'), info = $('pub-info');
  const titre = $('titre-publication'), fermer = boite.querySelector('.round');
  const actions = {
    publier: ['À publier','Choisis les séances partagées à mettre en ligne. Les brouillons personnels restent sur ton navigateur.','Publier sur le site'],
    retirer: ['Retirer du site','Choisis les séances à masquer pour le public. Elles resteront disponibles dans la gestion.','Retirer du site'],
    retablir: ['Séances retirées','Choisis les séances à rendre de nouveau visibles, dans leur dernière version publique.','Remettre en ligne'],
    annuler: ['Dernier envoi','Cet envoi peut être annulé en une seule fois. Les fiches de l’équipe seront conservées.','Annuler le dernier envoi']
  };
  const noms = { titre:'Titre', titre_original:'Titre original', date:'Jour', heure:'Horaire', version:'Version', tarif:'Tarif',
    categorie:'Catégorie', commentaire:'Commentaire', age_min:'Âge', duree_min:'Durée en minutes', realisateur:'Réalisation',
    acteurs_principaux:'Avec', genres:'Genres', annee:'Sortie', pays:'Pays', recompenses:'Récompenses', synopsis:'Synopsis',
    affiche_url:'Affiche', backdrops:'Photos', trailer_url:'Bande-annonce', allocine_url:'AlloCiné',
    imdb_id:'IMDb', tmdb_id:'TMDB', courts_metrages:'Courts métrages' };
  let action, liste, retenues, occupe = false, lecture = 0;
  const actuelle = id => enLigne.get(id)?.retire ? null : enLigne.get(id)?.fiche || site.get(id) || null;
  const resume = s => dateFR(s.date,true) + ' · ' + heure(s) + ' · ' + s.version;
  const fiche = item => item.apres || item.avant;
  const differents = item => Object.keys(noms).filter(k =>
    JSON.stringify(item.avant?.[k] ?? '') !== JSON.stringify(item.apres?.[k] ?? ''));
  function seances(mode) {
    if (mode === 'publier') return aPublier().map(d => ({
      id:d.id, revision:d.revision, avant:actuelle(d.id), apres:d.valide,
      raison: dossiers.get(d.id)?.brouillon ? 'Brouillon personnel en cours' :
        dossiers.get(d.id)?.retire ? 'Dans ta corbeille personnelle' :
        sourceModifiee({_id:d.id}) ? 'Programme automatique modifié. Vérifie et partage à nouveau cette séance.' : ''
    }));
    if (mode === 'annuler') return (diffusion.retour?.lignes || []).map(c =>
      ({ id:c.id, avant:actuelle(c.id), apres:c.fiche }));
    const resultat = [];
    for (const id of new Set([...site.keys(), ...enLigne.keys()])) {
      const actif = enLigne.get(id), s = actif?.fiche || site.get(id);
      if (!s || s.date < today() || !!actif?.retire !== (mode === 'retablir')) continue;
      resultat.push({id,avant:mode === 'retirer' ? s : null,apres:mode === 'retablir' ? s : null});
    }
    return resultat;
  }
  function message(texte = '', erreur = false) {
    $('pub-etat').textContent = texte;
    $('pub-etat').classList.toggle('echec',erreur);
    $('pub-etat').hidden = !texte;
  }
  function bloquer(valeur) {
    occupe = valeur;
    boite.querySelector('.pub-corps').inert = valeur;
    fermer.disabled = retour.disabled = suite.disabled = valeur;
  }
  function listeChoix(mode, conserver = false) {
    lecture++;
    message();
    action = mode;
    if (!conserver) retenues = new Set();
    liste = seances(mode).filter(fiche).sort((a,b) => (fiche(a).date+fiche(a).heure).localeCompare(fiche(b).date+fiche(b).heure));
    titre.textContent = 'Publication sur le site';
    choix.hidden = false;
    choix.replaceChildren();
    for (const [k,v] of Object.entries(actions)) {
      if ((k === 'annuler' && !diffusion.retour) || (k === 'retablir' && !seances(k).length)) continue;
      const boutonMode = bouton('',v[0],()=>listeChoix(k));
      boutonMode.setAttribute('aria-pressed',String(k === mode));
      choix.append(boutonMode);
    }
    info.textContent = actions[mode][1];
    if (mode === 'annuler') info.textContent = 'Envoi du ' + new Date(diffusion.retour.date).toLocaleString('fr-FR',
      {timeZone:'Europe/Paris',dateStyle:'short',timeStyle:'short'}) + '. ' + info.textContent;
    lignes.replaceChildren();
    const compter = () => {
      suite.disabled = !retenues.size;
      suite.textContent = retenues.size ? 'Vérifier ' + pluriel(retenues.size,'séance') : 'Vérifier la sélection';
    };
    for (const item of liste) {
      const s = fiche(item);
      const ligne = element('label','pub-ligne');
      const coche = element('input');
      coche.type = 'checkbox';
      if (mode === 'annuler') retenues.add(item.id);
      coche.checked = retenues.has(item.id);
      coche.disabled = mode === 'annuler' || !!item.raison;
      coche.onchange = () => {
        if (coche.checked) retenues.add(item.id);
        else retenues.delete(item.id);
        compter();
      };
      const contenu = element('span','pub-legende');
      contenu.append(element('strong','',s.titre),element('span','',resume(s)));
      const details = !item.apres ? 'Retrait du programme' : !item.avant ? (mode === 'publier' ? 'Nouvelle séance' : 'Retour au programme') :
        differents(item).map(k=>noms[k]).join(' · ') || 'Même contenu';
      contenu.append(element('small',item.raison ? 'pub-raison' : '',item.raison || details));
      ligne.append(coche,image(urlPublique(s.affiche_url),'pub-affiche','',true),contenu);
      lignes.append(ligne);
    }
    if (!liste.length) lignes.append(element('p','pub-vide',mode === 'publier' ? 'Aucune séance partagée en attente.' : 'Aucune séance disponible.'));
    if (diffusion.ecartes.length) message('Le programme automatique a changé. Certaines corrections ont été mises de côté pour éviter les doublons.',true);
    retour.textContent = 'Fermer';
    retour.onclick = () => boite.close();
    suite.hidden = false;
    suite.onclick = verifier;
    compter();
    boite.querySelector('.pub-corps').scrollTop = 0;
  }
  function valeur(k,v,images) {
    const bloc = element('div','pub-valeur');
    if (k === 'affiche_url' || k === 'backdrops') {
      for (const url of [v || []].flat()) {
        const img = element('img');
        img.alt = noms[k];
        img.src = urlPublique(url);
        bloc.append(img);
        if (images) images.push(img);
      }
    } else if (k === 'courts_metrages') {
      bloc.textContent = (v || []).map(c => c.texte || c.titre).join('\n');
    } else if (v) bloc.textContent = v;
    if (!bloc.hasChildNodes()) bloc.textContent = '—';
    return bloc;
  }
  async function verifier() {
    const tour = ++lecture;
    const lot = liste.filter(item=>retenues.has(item.id));
    if (!lot.length) return;
    const revision = {version:diffusion.version,base:diffusion.base,action,lot:lot.map(({id,revision})=>({id,revision}))};
    const images = [];
    titre.textContent = 'Dernière vérification';
    info.textContent = 'Ces changements seront visibles sur cinecarbonne.fr dès ta confirmation.';
    choix.hidden = true;
    lignes.replaceChildren();
    message();
    for (const item of lot) {
      const s = fiche(item);
      const carte = element('section','pub-carte');
      carte.append(element('h3','',s.titre),element('p','',resume(s)));
      if (!item.apres) carte.append(element('strong','pub-raison','Cette séance disparaîtra du site public.'));
      else {
        if (!item.avant) carte.append(element('strong','','Cette séance apparaîtra sur le site.'));
        const grille = element('div','pub-diff');
        grille.append(element('strong','','Actuellement'),element('strong','','Après confirmation'));
        for (const k of differents(item)) {
          grille.append(element('span','pub-champ',noms[k]),valeur(k,item.avant?.[k]),valeur(k,item.apres[k],images));
        }
        carte.append(grille);
      }
      lignes.append(carte);
    }
    retour.textContent = 'Retour';
    retour.onclick = () => listeChoix(action,true);
    suite.textContent = actions[action][2];
    suite.disabled = true;
    // Un double-clic sur « Vérifier » ne doit jamais confirmer l'envoi.
    suite.onclick = e => { if (e.detail < 2) envoyer(revision); };
    boite.querySelector('.pub-corps').scrollTop = 0;
    retour.focus();
    if (images.length) {
      message('Vérification des images…');
      const ok = await Promise.all(images.map(i => i.decode().then(()=>true,()=>false)));
      if (tour !== lecture || !boite.open) return;
      if (!ok.every(Boolean)) return message('Une image ne se charge pas. Vérifie la fiche avant de la publier.',true);
      message();
    }
    suite.disabled = false;
  }
  async function envoyer(demande) {
    if (occupe) return;
    bloquer(true);
    message('Mise à jour du site en cours…');
    try {
      const rep = await fetch('/gestion/publication',{
        method:'POST', cache:'no-store',redirect:'error',signal:AbortSignal.timeout(45000),
        headers:{'Content-Type':'application/json','X-Espace':document.body.dataset.espace},
        body:JSON.stringify({...demande,confirmation:true})
      });
      if (!rep.ok) {
        const motif = await rep.text();
        const texte = motif === 'horaire' ? 'Un horaire chevauche une autre séance publique. Vérifie les horaires ou sélectionne les deux séances concernées.' :
          motif === 'vide' ? 'Le programme ne peut pas être vidé.' :
          rep.status === 409 ? 'Le programme ou les validations ont changé. Rouvre Publication pour les vérifier.' :
          [401,403].includes(rep.status) ? 'Compte non autorisé ou session expirée.' :
          rep.status === 422 ? 'La fiche doit être vérifiée et partagée à nouveau avant publication.' : 'Envoi non confirmé. Actualise avant de réessayer.';
        message(texte,true);
        return;
      }
      const etat = await rep.json();
      actualiserDiffusion(etat);
      recomposer(selection?._id);
      const live = await fetch('/data/programme.json?version=' + encodeURIComponent(etat.version),{cache:'no-store',credentials:'omit'});
      const confirme = live.ok && live.headers.get('X-Programme-Version') === etat.version && Array.isArray(await live.json());
      titre.textContent = confirme ? 'Programme mis à jour' : 'Enregistrement effectué';
      info.textContent = confirme ? 'Le site public a bien renvoyé la nouvelle version du programme.' : 'La nouvelle version a été enregistrée. La vérification du site reste à faire.';
      lignes.replaceChildren();
      const lienSite = element('a','button','Voir le site public');
      lienSite.href = '/';
      lienSite.target = '_blank';
      lienSite.rel = 'noopener noreferrer';
      lignes.append(lienSite);
      message();
    } catch {
      message('La confirmation du site n’est pas arrivée. Ferme cette fenêtre et actualise avant de réessayer.',true);
    } finally {
      bloquer(false);
      suite.hidden = true;
      retour.textContent = 'Fermer';
      retour.onclick = () => boite.close();
      retour.focus();
    }
  }
  boite.oncancel = e => { if (occupe) e.preventDefault(); };
  boite.onclose = () => { lecture++; };
  $('ouvrir-publication').onclick = async () => {
    if (!diffusion?.droit || occupe) return;
    titre.textContent = 'Publication sur le site';
    choix.hidden = true;
    lignes.replaceChildren();
    info.textContent = 'Lecture des dernières validations…';
    message();
    suite.hidden = true;
    retour.textContent = 'Fermer';
    retour.onclick = () => boite.close();
    boite.showModal();
    await actualiser();
    if (!boite.open) return;
    if (!equipeLue || !diffusion?.droit) {
      info.textContent = 'Publication indisponible. Actualise la page pour vérifier ton accès.';
      return;
    }
    listeChoix('publier');
  };
})();
