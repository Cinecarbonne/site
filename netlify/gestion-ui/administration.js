'use strict';
(() => {
  const boite = $('administration'), menu = $('compte'), boutonFermer = boite.querySelector('.round');
  const corps = $('admin-corps'), liste = $('admin-liste'), info = $('admin-info');
  const accueil = $('admin-accueil'), confirmation = $('admin-confirmation');
  const formulaire = $('admin-inviter'), resultat = $('admin-resultat'), email = $('admin-email');
  const manuel = $('admin-manuel'), copier = $('admin-copier'), actualiser = $('admin-actualiser');
  const date = valeur => new Date(valeur).toLocaleString('fr-FR',{
    timeZone:'Europe/Paris',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'
  });
  let lien = '', invitation = null, cible = null, envoi = false, lecture;
  function signaler(texte = '', erreur = false) {
    info.hidden = !texte;
    info.textContent = texte;
    info.classList.toggle('echec',erreur);
    if (erreur) info.scrollIntoView({block:'nearest'});
  }
  async function requete(demande,signal) {
    const headers = { 'X-Espace':document.body.dataset.espace };
    if (demande) headers['Content-Type'] = 'application/json';
    const r = await fetch('/gestion/administration',{
      method:demande ? 'POST' : 'GET',headers,body:demande && JSON.stringify(demande),
      cache:'no-store',redirect:'error',signal:signal || AbortSignal.timeout(20000)
    }).catch(() => null);
    if (r?.ok) return r.json();
    if (r?.status === 401 || r?.status === 403) throw new Error('Reconnecte-toi avec ton compte administrateur.');
    if (r?.status === 400) throw new Error('Vérifie l’adresse mail du bénévole.');
    if (r?.status === 409) {
      if (await r.text() === 'existe') throw new Error('Cette adresse a déjà un compte ou une invitation. Consulte la liste des accès.');
      throw new Error('Cet accès a changé. Actualise la liste avant de continuer.');
    }
    throw new Error(demande ? 'Opération non confirmée. Actualise la liste avant de réessayer.' :
      'Lecture des accès impossible. Clique sur Actualiser pour réessayer.');
  }
  function effacerLien() {
    lien = '';
    invitation = null;
    manuel.value = '';
    manuel.hidden = true;
    $('admin-copie').textContent = $('admin-destinataire').textContent = $('admin-limite').textContent = '';
    formulaire.hidden = false;
    resultat.hidden = true;
  }
  function presenterLien(destinataire,reponse) {
    effacerLien();
    lien = reponse.lien;
    invitation = reponse.fiche;
    formulaire.reset();
    formulaire.hidden = true;
    resultat.hidden = false;
    $('admin-destinataire').textContent = destinataire;
    $('admin-limite').textContent = 'Valable jusqu’au ' + date(reponse.fin) + ' (heure de Paris).';
    corps.scrollTop = 0;
  }
  copier.onclick = async () => {
    const selection = lien;
    if (!selection) return;
    try {
      await navigator.clipboard.writeText(selection);
      if (lien === selection) $('admin-copie').textContent = 'Lien copié. Colle-le dans ton message au bénévole.';
    } catch {
      if (lien !== selection) return;
      manuel.value = selection;
      manuel.hidden = false;
      manuel.select();
      $('admin-copie').textContent = 'Copie le lien sélectionné, puis colle-le dans ton message.';
    }
  };
  $('admin-termine').onclick = () => { effacerLien(); email.focus(); };
  function revenir() {
    accueil.hidden = false;
    confirmation.hidden = true;
    cible = null;
    $('admin-cible').textContent = '';
  }
  function verifier(c,action) {
    const renouveler = action === 'renouveler';
    const actif = c.statut === 'actif';
    const libelle = renouveler ? 'Renouveler le lien' : actif ? 'Retirer l’accès' : 'Annuler l’invitation';
    cible = {action,email:c.email,revision:c.revision,confirmation:true};
    $('admin-question').textContent = libelle + ' ?';
    $('admin-cible').textContent = c.email;
    $('admin-consequence').textContent = renouveler ? 'L’ancien lien ne fonctionnera plus. Tu devras envoyer le nouveau lien au bénévole.' :
      actif ? 'La personne ne pourra plus se connecter, partager ou publier. Les séances déjà partagées et publiées seront conservées.' :
      'Le lien déjà envoyé ne permettra plus d’activer ce compte.';
    $('admin-confirmer').textContent = libelle;
    signaler();
    accueil.hidden = true;
    confirmation.hidden = false;
    $('admin-annuler').focus();
  }
  function ligne(c) {
    const li = element('li'), contact = element('div');
    const actif = c.statut === 'actif';
    const libelle = c.moi ? 'Administrateur · toi' : actif ? 'Compte actif' :
      c.statut === 'invite' ? 'En attente' : 'Invitation expirée';
    contact.append(element('strong','',c.email),element('span','admin-statut ' + c.statut,libelle));
    if (c.statut === 'invite') contact.append(element('span','admin-fin','jusqu’au ' + date(c.fin)));
    li.append(contact);
    if (!c.moi) {
      const actions = element('div','admin-actions');
      if (!actif) actions.append(bouton('button','Renouveler',()=>verifier(c,'renouveler')));
      actions.append(bouton('button admin-retirer',actif ? 'Retirer l’accès' : 'Annuler l’invitation',()=>verifier(c,'retirer')));
      li.append(actions);
    }
    return li;
  }
  async function charger(message = '',creation = false) {
    lecture?.abort();
    const requeteListe = lecture = new AbortController();
    liste.replaceChildren();
    actualiser.disabled = true;
    signaler('Lecture des accès…');
    try {
      const comptes = await requete(null,AbortSignal.any([lecture.signal,AbortSignal.timeout(15000)]));
      if (requeteListe.signal.aborted) return;
      if (invitation) {
        const actuelle = comptes.find(c=>c.email === invitation.email);
        if (!actuelle && creation) comptes.push(invitation);
        else if (actuelle?.statut !== 'invite' || actuelle.revision !== invitation.revision) effacerLien();
      }
      const ordre = c => c.moi ? 2 : c.statut === 'actif' ? 1 : 0;
      comptes.sort((a,b)=>ordre(a)-ordre(b) || a.email.localeCompare(b.email,'fr'));
      liste.replaceChildren(...comptes.map(ligne));
      signaler(message);
    } catch (e) {
      if (!requeteListe.signal.aborted) signaler(e.message,true);
    } finally {
      if (!requeteListe.signal.aborted) actualiser.disabled = false;
    }
  }
  async function enregistrerAcces(demande) {
    if (envoi) return;
    lecture?.abort();
    envoi = corps.inert = boutonFermer.disabled = true;
    signaler('Enregistrement…');
    try {
      const reponse = await requete(demande);
      revenir();
      if (reponse.lien) presenterLien(demande.email,reponse);
      else if ($('admin-destinataire').textContent === demande.email) effacerLien();
      charger(reponse.retire ? 'Accès retiré pour ' + demande.email + '.' : '',!!reponse.lien);
    } catch (e) {
      revenir();
      actualiser.disabled = false;
      signaler(e.message,true);
    } finally {
      envoi = corps.inert = boutonFermer.disabled = false;
      if (lien) copier.focus();
    }
  }
  formulaire.onsubmit = e => {
    e.preventDefault();
    enregistrerAcces({action:'inviter',email:email.value.trim().toLowerCase()});
  };
  $('admin-annuler').onclick = () => { revenir(); actualiser.focus(); };
  $('admin-confirmer').onclick = e => { if (cible && e.detail < 2) enregistrerAcces(cible); };
  actualiser.onclick = () => charger();
  $('ouvrir-admin').onclick = () => {
    menu.open = false;
    boite.showModal();
    charger();
  };
  boite.oncancel = e => {
    if (envoi || cible) e.preventDefault();
    if (!envoi && cible) revenir();
  };
  boite.onclose = () => {
    lecture?.abort();
    revenir();
    effacerLien();
    formulaire.reset();
    liste.replaceChildren();
    signaler();
    menu.querySelector('summary').focus();
  };
})();
