(function (root) {
  'use strict';
  const fichier = /^fichier:([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/;
  const media = src => fichier.exec(src)?.[1];
  const images = f => [...f.photos.map(p=>p.src),f.portrait.src,f.avecBandeau && f.bandeau.src].filter(Boolean);
  const actif = (f,jour) => (!f.debut || f.debut <= jour) && (!f.fin || jour <= f.fin);
  function lien(valeur) {
    if (typeof valeur !== 'string' || /[\u0000-\u0020<>]/.test(valeur) || valeur.length > 2000) return false;
    if (/^mailto:[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(valeur)) return true;
    try {
      const url = new URL(valeur);
      return ['https:','http:'].includes(url.protocol) && !url.username && !url.password;
    } catch { return false; }
  }
  const date = v => /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0,10) === v;
  const objet = (v,cles) => v && typeof v === 'object' && !Array.isArray(v) &&
    Object.keys(v).length === cles.length && cles.every(k=>Object.hasOwn(v,k));
  const court = v => typeof v === 'string' && v.length <= 350;
  const source = (v,local) => court(v) && (!!media(v) ||
    /^\/images\/[\w-]+\.(?:webp|jpe?g|png)$/i.test(v) || (local && /^local:[\da-f-]{36}$/.test(v)));
  function erreur(f,local = false) {
    if (!objet(f,['titre','surtitre','sousTitre','disposition','couleur','galerie','paragraphes','photos','portrait',
      'debut','fin','avecBandeau','bandeau']) || !['droite','gauche','large','reportage'].includes(f.disposition) ||
      !['creme','foret','grenat'].includes(f.couleur) || !['vignettes','mosaique'].includes(f.galerie) ||
      typeof f.avecBandeau !== 'boolean') return 'Vérifie la présentation de l’événement.';
    if (![f.titre,f.surtitre,f.sousTitre].every(court) || !f.titre.trim()) return 'Donne un titre à l’encart.';
    if (![f.debut,f.fin].every(v=>v === '' || (typeof v === 'string' && date(v))) ||
        (f.avecBandeau && !(f.debut && f.fin))) return 'Renseigne les deux dates de diffusion.';
    if (f.debut && f.fin && f.debut > f.fin) return 'La date de fin doit suivre la date de début ou être le même jour.';
    if (!Array.isArray(f.paragraphes) || !f.paragraphes.every(p=>Array.isArray(p) && p.every(t=>
      objet(t,['texte','gras','lien']) && typeof t.texte === 'string' && typeof t.gras === 'boolean' &&
      (t.lien === '' || lien(t.lien))))) return 'Vérifie les liens et les paragraphes.';
    if (!Array.isArray(f.photos) || f.photos.length > 24 || !f.photos.every(p=>
      objet(p,['src','legende','alt']) && source(p.src,local) && court(p.alt) && court(p.legende))) return 'Vérifie les photos (24 maximum) et leurs légendes.';
    if (!f.photos.length && !f.paragraphes.some(p=>p.some(t=>t.texte.trim()))) return 'Ajoute une image ou un paragraphe.';
    const p = f.portrait;
    if (!objet(p,['src','nom','commentaire','alt']) || (p.src !== '' && !source(p.src,local)) ||
        ![p.nom,p.commentaire,p.alt].every(court)) return 'Vérifie le portrait et son commentaire.';
    const b = f.bandeau;
    if (!objet(b,['src','surtitre','titre','sousTitre']) || (b.src !== '' && !source(b.src,local)) ||
        ![b.titre,b.surtitre,b.sousTitre].every(court)) return 'Vérifie le bandeau.';
    if (f.avecBandeau && (![b.titre,b.surtitre,b.sousTitre].every(v=>v.trim()) || !b.src))
      return 'Complète le pré-titre, le titre, le sous-titre et l’image du bandeau.';
    return '';
  }
  const api = {actif,images,media,lien,erreur};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FicheEvenement = api;
})(globalThis);
