(function () {
  'use strict';
  const {media,lien} = window.FicheEvenement;
  const el = (tag,classe,texte) => {
    const n = document.createElement(tag);
    if (classe) n.className = classe;
    if (texte) n.textContent = texte;
    return n;
  };
  const publicSrc = src => media(src) ? '/data/medias-evenements/' + media(src) : src;
  function image(photo,url) {
    const i = el('img');
    i.src = url(photo.src);
    i.alt = photo.alt || photo.legende || '';
    i.decoding = 'async';
    return i;
  }
  function bouton(nom,action) {
    const b = el('button');
    b.type = 'button';
    b.setAttribute('aria-label',nom);
    b.title = nom;
    b.onclick = action;
    return b;
  }
  function texte(paragraphes,zone,edition = false) {
    paragraphes.forEach(p=>{
      const ligne = el('p');
      for (const t of p) {
        let n = document.createTextNode(t.texte);
        if (t.gras) {
          const fort = el('strong');
          fort.append(n);
          n = fort;
        }
        if (t.lien && lien(t.lien)) {
          const a = el('a');
          a.href = t.lien;
          if (!edition) { a.target='_blank'; a.rel='noopener noreferrer'; }
          a.append(n);
          n = a;
        }
        ligne.append(n);
      }
      if (!ligne.textContent) ligne.append(el('br'));
      zone.append(ligne);
    });
  }
  function galerie(photos,index,url) {
    const d = el('dialog','ev-zoom');
    d.setAttribute('aria-label','Agrandissement des photos');
    const img = el('img'), legende = el('p');
    legende.setAttribute('aria-live','polite');
    const maj = delta => {
      index = (index+delta+photos.length)%photos.length;
      const p = photos[index];
      img.src = url(p.src);
      img.alt = p.alt || p.legende;
      legende.textContent = (photos.length>1 ? (index+1)+' / '+photos.length : '') +
        (p.legende ? (photos.length>1?' · ':'')+p.legende : '');
    };
    const fermer = bouton('Fermer la photo',()=>d.close());
    fermer.textContent='×';
    const bar = el('div');
    const prev = bouton('Photo précédente',()=>maj(-1)), next = bouton('Photo suivante',()=>maj(1));
    prev.textContent='‹';
    next.textContent='›';
    if (photos.length>1) bar.append(prev,legende,next);
    else bar.append(legende);
    d.onkeydown = e=>{ if (e.key==='ArrowRight') maj(1); if (e.key==='ArrowLeft') maj(-1); };
    d.onclose = ()=>d.remove();
    d.append(fermer,img,bar);
    document.body.append(d);
    maj(0);
    d.showModal();
  }
  function vignette(photos,i,url) {
    const p = photos[i];
    const b = bouton('Agrandir · '+(p.legende || p.alt || 'Photo '+(i+1)),()=>galerie(photos,i,url));
    b.append(image(p,url));
    return b;
  }
  function grille(photos,depart,fin,url) {
    const g = el('div','ev-grille');
    for (let i=depart;i<fin;i++) {
      const f = el('figure');
      f.append(vignette(photos,i,url));
      if (photos[i].legende) f.append(el('figcaption','',photos[i].legende));
      g.append(f);
    }
    return g;
  }
  function diaporama(photos,url) {
    const boite = el('div','ev-diapo'), cadre = el('figure'), rang = el('div','ev-miniatures');
    const choisir = index => {
      const legende = photos[index].legende;
      cadre.replaceChildren(vignette(photos,index,url));
      if (legende) cadre.append(el('figcaption','',legende));
      Array.from(rang.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    };
    photos.forEach((p,i)=>{
      const b = bouton('Afficher · '+(p.legende || p.alt || 'Photo '+(i+1)),()=>choisir(i));
      b.append(image(p,url));
      rang.append(b);
    });
    choisir(0);
    boite.append(cadre);
    if (photos.length>1) boite.append(rang);
    return boite;
  }
  function encart(id,f,url = publicSrc) {
    const bloc = el('article','ev-carte ev-'+f.couleur+' ev-'+f.disposition);
    bloc.id = id;
    bloc.setAttribute('aria-labelledby',id+'-titre');
    const corps = el('div','ev-corps'), intro = el('div','ev-intro'), texteBloc = el('div','ev-texte');
    const titre = el('h2','',f.titre || 'Titre de l’événement');
    titre.id = id+'-titre';
    if (f.surtitre) intro.append(el('div','ev-sur',f.surtitre));
    intro.append(titre);
    if (f.sousTitre) intro.append(el('div','ev-sous',f.sousTitre));
    texte(f.paragraphes,texteBloc);
    corps.append(intro,texteBloc);
    const p = f.portrait;
    if (p.src || p.nom || p.commentaire) {
      const portrait = el('aside','ev-portrait');
      const legende = el('div');
      if (p.src) portrait.append(image(p,url));
      if (p.nom) legende.append(el('strong','',p.nom));
      if (p.commentaire) legende.append(el('p','',p.commentaire));
      portrait.append(legende);
      corps.append(portrait);
      corps.classList.add('ev-invite');
    }
    const n = f.photos.length;
    if (f.disposition === 'reportage') {
      const haut = n<=3 ? n : Math.min(3,Math.ceil(n/2));
      if (n) bloc.append(grille(f.photos,0,haut,url));
      bloc.append(corps);
      if (n>haut) bloc.append(grille(f.photos,haut,n,url));
    } else {
      if (n) {
        corps.classList.add('ev-illustre');
        const photos = f.galerie==='mosaique' ? grille(f.photos,0,n,url) : diaporama(f.photos,url);
        photos.classList.add('ev-photos');
        corps.append(photos);
      }
      bloc.append(corps);
    }
    return bloc;
  }
  function bandeau(id,f,url = publicSrc) {
    const b = f.bandeau, a = el('a','ev-bandeau ev-'+f.couleur);
    a.href = '/evenement.html#'+id;
    if (b.src) a.append(image({src:b.src},url));
    const contenu = el('span','ev-invitation');
    if (b.surtitre) contenu.append(el('span','ev-sur',b.surtitre));
    contenu.append(el('strong','',b.titre || f.titre || 'Titre de l’événement'));
    if (b.sousTitre) contenu.append(el('span','ev-sous',b.sousTitre));
    const fleche = el('span','ev-fleche','→');
    fleche.setAttribute('aria-hidden','true');
    a.append(contenu,fleche);
    return a;
  }
  window.Encarts = {encart,bandeau,texte};
})();
