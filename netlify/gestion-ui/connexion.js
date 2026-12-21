'use strict';
(() => {
  const activation = location.pathname.replace(/\/$/, '') === '/gestion/invitation';
  const fragment = new URLSearchParams(location.hash.slice(1));
  if (location.hash) history.replaceState(null, '', location.pathname);
  const champ = id => document.getElementById(id);
  const form = document.querySelector('form');
  const envoyer = form.querySelector('[type=submit]');
  const email = champ('email'), mot = champ('mot'), bis = champ('bis');
  const erreur = champ('erreur');
  if (activation) {
    document.querySelector('h1').textContent = 'Première connexion';
    document.title = 'Première connexion · Ciné Carbonne';
    document.querySelector('.aide').hidden = true;
    document.querySelector('.acces a').hidden = false;
    champ('guide').textContent = 'Choisis un mot de passe réservé à Ciné Carbonne, différent de celui de ta messagerie.';
    email.value = fragment.get('email') || '';
    if (!email.value || !email.validity.valid || !/^[\w-]{43}$/.test(fragment.get('code') || '')) {
      form.hidden = true;
      champ('guide').textContent = 'Rouvre ton invitation personnelle pour activer ton accès.';
      return;
    }
    email.readOnly = true;
    mot.autocomplete = 'new-password';
    champ('conseil').hidden = false;
    champ('confirmation').hidden = false;
    bis.disabled = false;
    bis.required = true;
    envoyer.textContent = 'Activer mon compte';
  }
  champ('voir').onclick = () => {
    const visible = mot.type === 'password';
    mot.type = visible ? 'text' : 'password';
    champ('voir').textContent = visible ? 'Masquer' : 'Afficher';
    champ('voir').setAttribute('aria-pressed', String(visible));
  };
  envoyer.disabled = false;
  form.onsubmit = async e => {
    e.preventDefault();
    if (envoyer.disabled) return;
    erreur.textContent = '';
    if (activation && [...mot.value].length < 15) {
      erreur.textContent = 'Choisis au moins 15 caractères.';
      return mot.focus();
    }
    if (activation && mot.value !== bis.value) {
      erreur.textContent = 'Les deux mots de passe sont différents.';
      return bis.focus();
    }
    envoyer.disabled = true;
    try {
      const r = await fetch('/api/gestion', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'error',
        body: JSON.stringify({ action: activation ? 'activer' : 'entrer', email: email.value,
          mot: mot.value, code: activation ? fragment.get('code') : undefined })
      });
      if (r.status === 204) {
        mot.value = bis.value = '';
        if ('BroadcastChannel' in window) new BroadcastChannel('gestion-session').postMessage('connexion');
        return location.replace(location.pathname.replace(/\/$/,'') === '/gestion/evenements' ? '/gestion/evenements' : '/gestion/');
      }
      if (r.status === 429) erreur.textContent = 'Trop de tentatives. Réessaie dans une minute.';
      else if (r.status >= 500) throw new Error();
      else if (activation && r.status === 409) erreur.textContent = 'Ce compte est déjà activé. Utilise le lien ci-dessous pour te connecter.';
      else if (activation) erreur.textContent = 'Invitation invalide ou expirée. Demande une nouvelle invitation.';
      else erreur.textContent = 'Adresse mail ou mot de passe incorrect.';
    } catch {
      erreur.textContent = 'Connexion impossible pour le moment. Réessaie dans un instant.';
    }
    envoyer.disabled = false;
  };
})();
