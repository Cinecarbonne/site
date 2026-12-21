'use strict';
// L'administration utilise les mêmes petits composants que le programme.
const $ = id=>document.getElementById(id);
function element(tag,classe='',texte='') {
  const n = document.createElement(tag);
  if (classe) n.className=classe;
  n.textContent=texte;
  return n;
}
function bouton(classe,texte,action) {
  const n=element('button',classe,texte);
  n.type='button';
  n.onclick=action;
  return n;
}
(() => {
  const {media,lien,actif,images,erreur} = FicheEvenement;
  const {today} = CineSeances;
  const espace = document.body.dataset.espace;
  const champs=$('ev-champs'), dialogue=$('ev-dialogue'), zone=$('ev-contenu');
  const modeles=new Map(), partages=new Map(), brouillons=new Map(), fichiers=new Map(), urls=new Map();
  const chargements=new Map();
  const dateFR = v=>new Date(v+'T12:00Z').toLocaleDateString('fr-FR',{day:'numeric',month:'short',timeZone:'Europe/Paris'});
  const longue = v=>new Date(v+'T12:00Z').toLocaleDateString('fr-FR',{dateStyle:'long',timeZone:'Europe/Paris'});
  const periode = x=>x.debut && x.fin ? 'Du '+longue(x.debut)+' au '+longue(x.fin)+' inclus' :
    x.debut ? 'À partir du '+longue(x.debut) : x.fin ? 'Jusqu’au '+longue(x.fin)+' inclus' : 'Sans date limite';
  // Réutiliser la copie en mémoire pendant la frappe, sans écrire les images
  // partagées dans le stockage persistant du navigateur.
  const src = v=>{
    if (urls.has(v)) return urls.get(v);
    if (!media(v)) return v;
    const chemin='/gestion/illustration/'+media(v);
    if (!chargements.has(v)) {
      chargements.set(v,fetch(chemin,{cache:'no-store',redirect:'error'}).then(async r=>{
        if (r.ok) urls.set(v,URL.createObjectURL(await r.blob()));
      }).catch(()=>{}).finally(()=>chargements.delete(v)));
    }
    return chemin;
  };
  const vide = () => ({
    surtitre:'',titre:'',sousTitre:'',paragraphes:[],disposition:'droite',couleur:'creme',galerie:'vignettes',
    photos:[],portrait:{nom:'',commentaire:'',src:'',alt:''},debut:'',fin:'',avecBandeau:false,
    bandeau:{src:'',surtitre:'',titre:'',sousTitre:''}
  });
  let id, f, volet='texte', base, local, occupe=false, enLigne=false, conflit=false, generation=0;
  let programme=[], fileSauvegarde=Promise.resolve(), dernierChargement=0;
  const alerte = (message='')=>{ $('ev-alerte').textContent=message; $('ev-alerte').hidden=!message; };
  const aide = texte=>element('p','aide',texte);
  const action = (texte,fn,classe='')=>bouton('button '+classe,texte,fn);
  function vue(nom) {
    $('atelier').dataset.vue=nom;
    for (const b of $('ev-mobile').children) b.setAttribute('aria-pressed',String(b.dataset.vue===nom));
  }
  for (const b of $('ev-mobile').children) b.onclick=()=>vue(b.dataset.vue);
  const affiche = (p,classe='')=>{
    const i=element('img',classe);
    i.src=src(p || '/icons/CC-192.png'); i.alt='';
    return i;
  };
  function lireTexte(racine) {
    const paragraphes=[];
    let ligne=[];
    const terminer = () => {
      if (ligne.length) paragraphes.push(ligne);
      ligne=[];
    };
    function lire(n,gras=false,href='') {
      if (n.nodeType===3) {
        if (n.data) ligne.push({texte:n.data,gras,lien:href});
        return;
      }
      if (n.nodeType!==1) return;
      const bloc=['DIV','P','LI'].includes(n.tagName);
      if (bloc || n.tagName==='BR') terminer();
      if (n.tagName==='A' && lien(n.href)) href=n.href;
      for (const enfant of n.childNodes) lire(enfant,gras||['STRONG','B'].includes(n.tagName),href);
      if (bloc) terminer();
    }
    for (const n of racine.childNodes) {
      if (n.nodeType===3 && !n.data.trim() && !ligne.length) continue;
      lire(n);
    }
    terminer();
    return paragraphes;
  }
  // Les deux encarts de départ sont lus dans les sources du site. L'original
  // reste éditable à la main et ne sera jamais écrit par l'éditeur.
  async function chargerModeles() {
    const html = async path=>{
      const r=await fetch(path,{credentials:'omit',cache:'no-store'});
      if (!r.ok) throw Error('Les encarts sur mesure sont indisponibles.');
      return new DOMParser().parseFromString(await r.text(),'text/html');
    };
    const [page,accueil]=await Promise.all([html('/evenement.html'),html('/')]);
    const photo = i=>({src:'/'+i.getAttribute('src').replace(/^\.?\//,''),alt:i.alt,legende:''});
    const contenu = n=>n?.textContent.trim().replace(/\s+/g,' ')||'';
    const texte = valeur=>[{texte:valeur,gras:false,lien:''}];
    const c=page.querySelector('[data-encart="les-chemins-de-nos-vies"]');
    const b=accueil.querySelector('[data-encart="les-chemins-de-nos-vies"]');
    if (c && b) {
      const guest=c.querySelector('.chemins-guest'), nom=contenu(guest.querySelector('strong'));
      const portrait=photo(guest.querySelector('img'));
      const titre=contenu(c.querySelector('h2')),surtitre=contenu(c.querySelector('.chemins-date')).replace('ici ','ici · ');
      const vers=c.querySelector('.chemins-vers').innerText || contenu(c.querySelector('.chemins-vers'));
      const fin=c.querySelector('time').dateTime.slice(0,10);
      modeles.set(c.id,{...vide(),titre,surtitre,disposition:'reportage',couleur:'foret',avecBandeau:true,
        paragraphes:[texte(contenu(c.querySelector('.chemins-date + h2 + p'))),texte(vers.trim().replace(/\s+/g,' '))],
        photos:[...c.querySelectorAll('.chemins-stills img,.chemins-portraits img')].map(photo),
        portrait:{src:portrait.src,alt:portrait.alt,nom,commentaire:contenu(guest.querySelector('p')).slice(nom.length).trim()},
        debut:today() < fin ? today() : fin,fin,
        bandeau:{titre,surtitre,sousTitre:contenu(b.querySelector('.chemins-meeting')),src:photo(b.querySelector('img')).src}
      });
    }
    const r=page.querySelector('[data-encart="recrutement"]');
    if (r) modeles.set(r.id,{...vide(),titre:contenu(r.querySelector('h2')),photos:[photo(r.querySelector('img'))],
      paragraphes:lireTexte(r.querySelector('.recruit-text'))});
  }
  async function requete(nom,body) {
    const headers={'X-Espace':espace};
    if (typeof body==='string') headers['Content-Type']='application/json';
    const r=await fetch('/gestion/'+nom,{method:body?'POST':'GET',headers,body,redirect:'error',cache:'no-store',
      signal:AbortSignal.timeout(35000)}).catch(()=>null);
    if (r?.ok) return r;
    if (r?.status===409) throw Error('Un bénévole a déjà modifié cet encart. Actualise avant de continuer. Ton brouillon est conservé.');
    if (r?.status===401 || r?.status===403) throw Error('Session expirée. Reconnecte-toi avec le même compte.');
    if (r?.status===422) throw Error(await r.text());
    if (r?.status===413) throw Error('Le contenu est trop volumineux.');
    throw Error('Connexion interrompue. Actualise pour vérifier la dernière version.');
  }
  function appliquer(data) {
    partages.clear();
    for (const l of data.lignes) partages.set(l.id,l);
    enLigne=true;
  }
  function ouvrirBase() {
    return new Promise((ok,ko)=>{
      const r=indexedDB.open('cinecarbonne.evenements.'+espace,1);
      r.onupgradeneeded=()=>r.result.createObjectStore('brouillons',{keyPath:'id'});
      r.onerror=()=>ko(r.error);
      r.onsuccess=()=>{local=r.result;ok();};
    });
  }
  const transaction = (mode,fn)=>new Promise((ok,ko)=>{
    const tx=local.transaction('brouillons',mode);
    const r=fn(tx.objectStore('brouillons'),tx);
    tx.oncomplete=()=>ok(r?.result);
    tx.onabort=()=>ko(Error('Sauvegarde locale impossible. Vérifie la place disponible et les autres onglets.'));
  });
  function ecrire(cle,suivant,ancienne) {
    const copie=suivant && structuredClone(suivant);
    const op=fileSauvegarde.then(()=>transaction('readwrite',(table,tx)=>{
      const r=table.get(cle);
      r.onsuccess=()=>{
        if (r.result?.jeton!==ancienne) { tx.abort(); return; }
        if (copie) table.put(copie); else table.delete(cle);
      };
    }));
    fileSauvegarde=op.catch(e=>{
      conflit=true;
      $('ev-sauve').textContent='Non enregistré';
      alerte(e.message+' Recharge avant de poursuivre.');
      actions();
    });
    return op;
  }
  function memoriser() {
    if (conflit || !local) return;
    const ancienne=brouillons.get(id)?.jeton;
    const d={id,fiche:f,base,jeton:crypto.randomUUID(),photos:{}};
    for (const v of [...images(f),f.bandeau.src]) if (fichiers.has(v)) d.photos[v]=fichiers.get(v);
    brouillons.set(id,d);
    $('ev-sauve').textContent='Enregistrement…';
    ecrire(id,d,ancienne).then(()=>{
      if (d===brouillons.get(id) && d.id===id) $('ev-sauve').textContent='Brouillon enregistré';
    }).catch(()=>{});
    liste();
    actions();
  }
  function modifier() {
    memoriser();
    rendu();
  }
  function ficheDe(cle) {
    return brouillons.get(cle)?.fiche || partages.get(cle)?.partage || modeles.get(cle);
  }
  function libelle(cle) {
    const l=partages.get(cle), p=l?.publication;
    if (brouillons.has(cle)) return 'Brouillon';
    if (l?.partage && l.revision!==p?.revision && p?.mode!=='retire') return 'Partagé';
    if (p?.mode==='retire') return 'Retiré';
    if (p?.mode!=='publie') return 'Sur mesure';
    return actif(p.fiche,today()) ? 'En ligne' : p.fiche.debut>today() ? 'Planifié' : 'Terminé';
  }
  function liste() {
    const elements=[];
    const cles=new Set([...brouillons.keys(),...partages.keys(),...modeles.keys()]);
    for (const cle of cles) {
      const x=ficheDe(cle);
      if (!x) continue;
      const item=bouton('ev-item','',()=>{selectionner(cle);vue('apercu');});
      item.setAttribute('aria-current',String(id===cle));
      const info=element('span'), etat=libelle(cle);
      info.append(element('strong','',x.titre||'Sans titre'));
      info.append(element('small','',(x.avecBandeau ? 'Avec bandeau' : 'Annonce') +
        (x.fin && !modeles.has(cle) ? ' · fin le '+dateFR(x.fin) : '')));
      info.append(element('em',['Brouillon','Partagé','Retiré'].includes(etat)?'attente':'',etat));
      item.append(affiche(x.photos[0]?.src||x.bandeau.src),info);
      elements.push(item);
    }
    $('ev-liste').replaceChildren(...elements);
  }
  function selectionner(cle) {
    generation++;
    id=cle;
    f=id && structuredClone(ficheDe(id));
    base=brouillons.has(id)?brouillons.get(id).base:partages.get(id)?.version||null;
    $('ev-sauve').textContent=brouillons.has(id)?'Brouillon enregistré':'';
    volet='texte';
    liste();
    actions();
    rendu();
    panneau();
    $('ev-scene').scrollTop=0;
  }
  function montrer(zone,x,interactif=false) {
    zone.replaceChildren();
    if (!x) return;
    if (x.avecBandeau) {
      const b=Encarts.bandeau('apercu',x,src);
      b.onclick=e=>{e.preventDefault();if(interactif) choisirVolet('bandeau');};
      zone.append(element('div','ev-repere','Au-dessus du programme'),b);
    }
    const c=Encarts.encart('apercu-'+zone.id,x,src);
    if (interactif) c.onclick=e=>{
      if (e.target.closest('button,a')) return;
      choisirVolet(e.target.closest('.ev-portrait') ? 'style' : e.target.closest('.ev-photos,.ev-grille') ? 'photos' : 'texte');
    };
    zone.append(element('div','ev-repere','Page Événements'),c);
  }
  function rendu() { montrer($('ev-rendu'),f,true); }
  $('ev-telephone').onclick=()=>{
    const oui=$('ev-rendu').classList.toggle('mobile');
    $('ev-telephone').setAttribute('aria-pressed',String(oui));
  };
  $('ev-grand').onclick=()=>{ montrer($('ev-grand-rendu'),f); $('ev-plein').showModal(); };
  function popup(titre,large=false) {
    $('ev-question').textContent=titre;
    $('ev-message').hidden=true;
    zone.replaceChildren();
    $('ev-actions').replaceChildren(action('Retour',()=>dialogue.close()));
    dialogue.classList.toggle('large',large);
    dialogue.showModal();
    zone.scrollTop=0;
  }
  function suite(label,fn) {
    const b=action(label,e=>{if (!occupe && e.detail<2) fn();},'primary');
    $('ev-actions').append(b);
    return b;
  }
  function message(t) { $('ev-message').hidden=!t; $('ev-message').textContent=t; }
  for (const d of document.querySelectorAll('dialog')) d.querySelector('.round').onclick=()=>d.close();
  dialogue.oncancel=e=>{ if (occupe) e.preventDefault(); };
  function verrouiller(v) {
    occupe=v;
    dialogue.querySelector('.round').disabled=v;
    $('ev-actions').inert=zone.inert=v;
    $('atelier').inert=v;
    $('ev-mobile').inert=v;
  }
  async function abandonner() {
    try {
      await ecrire(id,null,brouillons.get(id)?.jeton);
      brouillons.delete(id);
      dialogue.close();
      selectionner(ficheDe(id)?id:[...partages.keys(),...modeles.keys(),...brouillons.keys()].find(ficheDe));
      vue('liste');
    } catch (e) { message(e.message); }
  }
  async function envoyer(type,cle,version) {
    verrouiller(true);
    message('Enregistrement…');
    try {
      await fileSauvegarde;
      if (conflit || id!==cle) throw Error('Recharge la page avant de continuer.');
      const objet={action:type,id:cle,version,confirmation:true};
      if (type==='partager') {
        const x=structuredClone(f);
        const remplacements=new Map();
        const locales=[...new Set(images(x).filter(v=>v.startsWith('local:')))];
        for (const v of locales) {
          message('Envoi de la photo '+(remplacements.size+1)+' sur '+locales.length+'…');
          const r=await requete('illustration',fichiers.get(v));
          remplacements.set(v,await r.text());
        }
        for (const p of [...x.photos,x.portrait,x.bandeau]) p.src=remplacements.get(p.src)||p.src;
        if (!x.avecBandeau) x.bandeau={src:'',titre:'',surtitre:'',sousTitre:''};
        objet.contenu=x;
      }
      const r=await requete('encarts',JSON.stringify(objet));
      appliquer(await r.json());
      if (type==='partager') {
        await ecrire(id,null,brouillons.get(id)?.jeton);
        brouillons.delete(id);
      }
      selectionner(cle);
      dialogue.close();
      vue('liste');
      alerte();
    } catch (e) { message(e.message); }
    finally { verrouiller(false); }
  }
  const confirmations={
    partager:['Vérifier le brouillon','Valider et partager','Seule l’équipe verra cette version. Le site public reste inchangé.'],
    publier:['Dernière vérification','Publier sur le site','Ce contenu sera visible sur le site pendant la période indiquée.'],
    retirer:['Retirer du site ?','Retirer du site','L’encart et son éventuel bandeau disparaîtront du site. La fiche de l’équipe sera conservée.'],
    annuler:['Annuler le dernier envoi ?','Confirmer le retour','La version publique précédente sera rétablie.'],
    original:['Reprendre la création sur mesure ?','Rétablir l’original','Le site reprendra le bloc HTML d’origine. La version partagée sera conservée.']
  };
  function verifier(type) {
    const l=partages.get(id), version=l?.version||null, cle=id;
    const [titre,label,description]=confirmations[type];
    const x=type==='original'?modeles.get(id):type==='annuler'?
      (l.avant.mode==='original'?modeles.get(id):l.avant.fiche):type==='retirer'?
      (l?.publication?.fiche||modeles.get(id)):f;
    popup(titre,!!x);
    zone.append(element('strong','',description));
    if (x) {
      if (['partager','publier'].includes(type)) zone.append(aide(periode(x)+' · heure de Paris.'));
      if (type==='publier' && x.debut>today() && (modeles.has(id)||l.publication?.mode==='publie'))
        zone.append(aide('Attention, l’encart actuel sera retiré dès maintenant. Son remplaçant apparaîtra à la date de début.'));
      if (type==='publier' && modeles.has(id)) zone.append(aide('La mise en page manuelle reste disponible avec « Rétablir l’original ».'));
      const aperçu=element('div');
      aperçu.id='ev-relecture';
      montrer(aperçu,x);
      zone.append(aperçu);
    } else zone.append(aide('L’événement ne sera plus visible sur le site.'));
    const confirmer=suite(label,()=>envoyer(type,cle,version));
    if (type==='partager'||type==='publier') {
      const pb=erreur(x,true);
      if (pb) {message(pb);confirmer.disabled=true;return;}
      if (x.fin && x.fin<today() && type==='publier') {
        message('Ces dates sont passées. Corrige-les avant la publication.'); confirmer.disabled=true;return;
      }
      confirmer.disabled=true;
      Promise.all([...zone.querySelectorAll('img')].map(i=>i.decode())).then(()=>{confirmer.disabled=false;})
        .catch(()=>{if (confirmer.isConnected) message('Une image ne se charge pas. Vérifie les photos.');});
    }
  }
  function actions() {
    const a=$('ev-validations'), l=partages.get(id), p=l?.publication;
    a.replaceChildren();
    if (!f || conflit) return;
    const boutonAction=(titre,type,primaire=false)=>{
      const b=action(titre,()=>verifier(type),primaire?'primary':'');
      b.disabled=!enLigne;
      a.append(b);
    };
    if (brouillons.has(id)) {
      if ((l?.version||null)!==base) {
        a.append(aide('L’équipe a modifié cet événement. Conserve une copie avant de reprendre sa version.'));
        a.append(action('Dupliquer mon brouillon',()=>creer(structuredClone(f))));
      } else {
        a.append(aide('Brouillon personnel sur cet appareil.'));
        boutonAction('Vérifier le brouillon','partager',true);
      }
      a.append(bouton('ev-discret','Abandonner le brouillon',()=>{
        popup('Abandonner le brouillon ?');
        zone.append(aide('Seule ta copie personnelle de « '+(f.titre||'Sans titre')+' » sera supprimée.'));
        suite('Abandonner',abandonner);
      }));
      return;
    }
    if (l?.partage && l.revision!==p?.revision) {
      a.append(aide('Cette version est partagée avec l’équipe.'));
      boutonAction('Vérifier la publication','publier',true);
    } else if (modeles.has(id) && !l?.partage) a.append(aide('Aperçu adapté du site. La version sur mesure reste intacte tant que tu ne publies pas.'));
    else if (p?.mode==='publie') a.append(aide((actif(f,today())?'Cette version est en ligne. ':'')+periode(f)+'.'));
    if (p?.mode==='publie' && actif(p.fiche,today())) {
      const voir=element('a','button','Voir sur le site');
      voir.href='/evenement.html#'+id;
      voir.target='_blank';voir.rel='noopener noreferrer';
      a.append(voir);
    }
    a.append(action('Dupliquer',()=>creer(structuredClone(f))));
    if (p?.mode==='publie'||(modeles.has(id)&&(!p||p.mode==='original'))) boutonAction('Retirer du site','retirer');
    if (p && p.mode!=='original' && modeles.has(id)) boutonAction('Rétablir l’original','original');
    if (l?.avant) boutonAction('Annuler le dernier envoi','annuler');
  }
  function champ(label,objet,cle,type='text',apres) {
    const l=element('label','ev-champ',label),n=element(type==='textarea'?'textarea':'input');
    if (type!=='textarea') n.type=type;
    n.value=objet[cle];
    n.maxLength=350;
    n.name=cle;
    n.oninput=()=>{
      const ancien=objet[cle];
      objet[cle]=n.value;
      if (apres) apres(ancien,n.value);
      modifier();
    };
    l.append(n);
    return l;
  }
  function choix(label,valeur,options,fn) {
    const l=element('label','ev-champ',label), n=element('select');
    for (const [k,v] of options) n.append(new Option(v,k));
    n.value=valeur;
    n.onchange=()=>{fn(n.value);modifier();panneau(true);};
    l.append(n);
    return l;
  }
  function caseACocher(label,oui,fn) {
    const l=element('label','ev-case'), n=element('input');
    n.type='checkbox'; n.checked=oui;
    n.onchange=()=>{fn(n.checked);modifier();panneau(true);};
    l.append(n,document.createTextNode(label));
    return l;
  }
  function riche() {
    const bloc=element('div'), barre=element('div','ev-format'), ed=element('div');
    ed.contentEditable='true'; ed.id='ev-rich'; ed.role='textbox';
    ed.setAttribute('aria-multiline','true');
    ed.setAttribute('aria-label','Paragraphes');
    Encarts.texte(f.paragraphes,ed,true);
    const maj=()=>{ f.paragraphes=lireTexte(ed);modifier(); };
    ed.oninput=maj;
    ed.onpaste=e=>{
      e.preventDefault();
      document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));
    };
    ed.ondrop=e=>e.preventDefault();
    ed.onclick=e=>{ if (e.target.closest('a')) e.preventDefault(); };
    const commande=(nom,valeur)=>{
      ed.focus();
      document.execCommand(nom,false,valeur);
      maj();
    };
    function ajouterLien() {
      const selection=getSelection();
      const plage=selection.rangeCount && ed.contains(selection.anchorNode) && ed.contains(selection.focusNode) ?
        selection.getRangeAt(0).cloneRange():null;
      const valeurs={texte:plage?.toString()||'',url:''};
      popup('Ajouter un lien');
      zone.append(champ('Texte du lien',valeurs,'texte'),champ('Adresse du site ou adresse mail',valeurs,'url'));
      zone.querySelectorAll('input')[valeurs.texte?1:0].focus();
      suite('Insérer le lien',()=>{
        let url=valeurs.url.trim();
        if (/^[^:/ ]+@[^ ]+$/.test(url)) url='mailto:'+url;
        else if (!url.includes(':') && url.includes('.')) url='https://'+url;
        if (!lien(url) || !valeurs.texte.trim()) return message('Renseigne un texte et une adresse valide.');
        dialogue.close();
        ed.focus();
        const r=plage||document.createRange();
        if (!plage) { r.selectNodeContents(ed);r.collapse(false); }
        const sel=getSelection();
        sel.removeAllRanges();sel.addRange(r);
        if (!r.collapsed && valeurs.texte===r.toString()) commande('createLink',url);
        else {
          const a=element('a','',valeurs.texte);
          a.href=url;
          r.deleteContents();
          r.insertNode(a); r.setStartAfter(a); r.collapse(true);
          sel.removeAllRanges();sel.addRange(r);maj();
        }
      });
    }
    for (const [label,fn] of [['Gras',()=>commande('bold')],['Lien',ajouterLien],['Retirer le lien',()=>commande('unlink')]]) {
      const b=bouton('',label,fn);
      b.onmousedown=e=>e.preventDefault();
      barre.append(b);
    }
    bloc.append(element('strong','ev-champ','Paragraphes'),barre,ed);
    return bloc;
  }
  async function reduire(file) {
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) throw Error('Choisis un JPEG, un PNG ou un WebP.');
    const image=await createImageBitmap(file);
    try {
      const toile=document.createElement('canvas'), ctx=toile.getContext('2d');
      for (const max of [2400,1600,1100]) {
        const ratio=Math.min(1,max/Math.max(image.width,image.height));
        toile.width=Math.max(1,Math.round(image.width*ratio));
        toile.height=Math.max(1,Math.round(image.height*ratio));
        ctx.drawImage(image,0,0,toile.width,toile.height);
        const encoder=type=>new Promise(ok=>toile.toBlob(ok,type,.9));
        let blob=await encoder('image/webp');
        if (blob?.type!=='image/webp') blob=await encoder('image/jpeg');
        if (blob && blob.size<=2500000) return blob;
      }
    } finally {image.close();}
    throw Error('Image trop volumineuse.');
  }
  function ajout(label,fn,plusieurs=false) {
    const l=element('label','ev-ajout',label),n=element('input');
    n.type='file';n.multiple=plusieurs;n.accept='image/jpeg,image/png,image/webp';
    n.onchange=async()=>{
      const tour=generation;
      if (plusieurs && f.photos.length+n.files.length>24) return alerte('Tu peux choisir jusqu’à 24 photos par encart.');
      verrouiller(true);
      try {
        alerte();
        for (const file of n.files) {
          const blob=await reduire(file);
          if (tour!==generation) return;
          const cle='local:'+crypto.randomUUID();
          fichiers.set(cle,blob);
          urls.set(cle,URL.createObjectURL(blob));
          fn(cle);
          modifier();
        }
      } catch(e) { alerte('Import impossible. '+e.message); }
      finally { verrouiller(false);panneau(true); }
    };
    l.append(n);
    return l;
  }
  function photos() {
    champs.append(ajout('+ Ajouter des photos',v=>{
      f.photos.push({src:v,alt:'',legende:''});
      if (f.avecBandeau && !f.bandeau.src) f.bandeau.src=v;
    },true),aide('JPEG, PNG ou WebP. La première photo sert aussi de miniature dans le menu des événements.'));
    if (f.photos.length>1 && f.disposition!=='reportage') champs.append(choix('Présentation des photos',f.galerie,
      [['vignettes','Grande image et miniatures'],['mosaique','Mosaïque']],v=>f.galerie=v));
    f.photos.forEach((p,i)=>{
      const bloc=element('div','ev-photo'), ligne=element('div','ev-photo-actions');
      ligne.append(affiche(p.src));
      const outil=(label,symbole,fn)=>{
        const b=bouton('',symbole,()=>{fn();modifier();panneau(true);});
        b.title=label;b.setAttribute('aria-label',label);
        ligne.append(b);
      };
      if (i>0) outil('Avancer la photo '+(i+1),'↑',()=>{f.photos.splice(i-1,0,...f.photos.splice(i,1));});
      if (i<f.photos.length-1) outil('Reculer la photo '+(i+1),'↓',()=>{f.photos.splice(i+1,0,...f.photos.splice(i,1));});
      outil('Retirer la photo '+(i+1),'Retirer',()=>{f.photos.splice(i,1);});
      bloc.append(ligne,champ('Légende',p,'legende'),champ('Description pour les lecteurs d’écran',p,'alt'));
      champs.append(bloc);
    });
  }
  function style() {
    champs.append(choix('Disposition',f.disposition,[['droite','Image à droite'],['gauche','Image à gauche'],
      ['large','Image en pleine largeur'],['reportage','Reportage · deux rangées de photos']],v=>f.disposition=v));
    if (f.disposition==='reportage') champs.append(aide('Les photos encadrent le texte à partir de quatre images. Le portrait se place à côté du texte ou en dessous sur téléphone.'));
    const themes=element('div','ev-themes');
    for (const [k,v] of [['creme','Clair'],['foret','Forêt'],['grenat','Grenat']]) {
      const b=bouton('',v,()=>{ f.couleur=k;modifier();panneau(true); });
      b.prepend(element('i','ev-'+k));
      b.setAttribute('aria-pressed',String(f.couleur===k));
      themes.append(b);
    }
    champs.append(element('strong','ev-champ','Couleurs'),themes,element('strong','','Portrait commenté'));
    const p=f.portrait;
    if (p.src) champs.append(affiche(p.src,'ev-bandeau-photo'),action('Retirer le portrait',()=>{p.src='';modifier();panneau(true);}));
    champs.append(ajout(p.src?'Changer le portrait':'+ Ajouter un portrait',v=>p.src=v),
      champ('Nom ou titre',p,'nom'),champ('Commentaire',p,'commentaire','textarea'));
    if (p.src) champs.append(champ('Description du portrait',p,'alt'));
  }
  function synchroniser(k) {
    return (ancien,v)=>{ if (!f.bandeau[k] || f.bandeau[k]===ancien) f.bandeau[k]=v; };
  }
  function bandeau() {
    const b=f.bandeau;
    champs.append(caseACocher('Bandeau au-dessus du programme',f.avecBandeau,oui=>{
      f.avecBandeau=oui;
      if (oui) {
        f.debut ||= today();
        for (const k of ['surtitre','titre','sousTitre']) b[k] ||= f[k];
        b.src ||= f.photos[0]?.src||'';
      }
    }));
    const dates=element('div','ev-dates');
    dates.append(champ('Début',f,'debut','date'),champ('Fin',f,'fin','date'));
    if (!f.avecBandeau) {
      champs.append(aide('Cette annonce reste sur la page Événements. Active le bandeau pour la relayer aussi au-dessus du programme.'));
      champs.append(element('strong','','Dates de l’annonce'),dates,aide('Facultatif. Laisse les dates vides pour une annonce sans limite de temps.'));
      return;
    }
    champs.append(aide('L’encart et le bandeau seront visibles pendant toute la période choisie, dates incluses, à l’heure de Paris.'));
    if (programme.length) champs.append(choix('Reprendre une séance (facultatif)','',[['','Choisir dans le programme…'],
      ...programme.map((s,i)=>[String(i),dateFR(s.date)+' · '+s.heure+' · '+s.titre])],v=>{
      if (!v) return;
      const s=programme[Number(v)];
      f.fin=s.date;
      if (!f.debut||f.debut>s.date) f.debut=today();
      f.titre = b.titre = s.titre;
      const date=new Date(s.date+'T12:00Z').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Paris'});
      b.surtitre=date+' à '+s.heure.replace(':',' h ');
      f.surtitre = b.surtitre;
    }));
    const recopier = k=>(avant,v)=>{ if (!f[k] || f[k]===avant) f[k]=v; };
    champs.append(dates,champ('Pré-titre',b,'surtitre','text',recopier('surtitre')),
      champ('Titre du bandeau',b,'titre','text',recopier('titre')),champ('Sous-titre',b,'sousTitre','text',recopier('sousTitre')));
    if (b.src) champs.append(affiche(b.src,'ev-bandeau-photo'));
    if (f.photos.length) champs.append(choix('Image du bandeau',b.src,
      [...(f.photos.some(p=>p.src===b.src)?[]:[[b.src,b.src?'Image indépendante':'Choisir une photo…']]),
        ...f.photos.map((p,i)=>[p.src,'Photo '+(i+1)+(p.legende?' · '+p.legende:'')])],v=>b.src=v));
    champs.append(ajout('Importer une image de bandeau',v=>b.src=v));
  }
  function panneau(conserver=false) {
    const y=conserver?champs.scrollTop:0;
    champs.replaceChildren();
    for (const b of $('ev-sections').children) {
      b.setAttribute('aria-pressed',String(b.dataset.volet===volet));
      b.disabled=!f;
    }
    if (!f) return;
    if (volet==='texte') champs.append(champ('Titre',f,'titre','text',synchroniser('titre')),
      champ('Surtitre',f,'surtitre','text',synchroniser('surtitre')),champ('Sous-titre',f,'sousTitre','text',synchroniser('sousTitre')),
      riche(),aide('Sélectionne des mots pour les mettre en gras ou ajouter un lien. Entrée crée un paragraphe.'));
    if (volet==='photos') photos();
    if (volet==='style') style();
    if (volet==='bandeau') bandeau();
    champs.scrollTop=y;
  }
  function choisirVolet(v) { volet=v;panneau();vue('editer'); }
  for (const b of $('ev-sections').children) b.onclick=()=>choisirVolet(b.dataset.volet);
  function creer(x) {
    const cle='evenement-'+crypto.randomUUID();
    id=cle;f=x;base=null;
    memoriser();
    selectionner(cle);
    choisirVolet(x.avecBandeau?'bandeau':'texte');
    champs.querySelector('input[type=text]')?.focus();
  }
  $('ev-creer').onclick=()=>{
    popup('Créer un événement');
    for (const [avec,titre,description] of [
      [false,'Annonce','Un encart sur la page Événements, par exemple pour recruter des bénévoles.'],
      [true,'Événement avec bandeau','Un encart et un bandeau cliquable au-dessus du programme, entre deux dates.']
    ]) {
      const choix=bouton('ev-choix','',()=>{
        dialogue.close();
        creer(avec?{...vide(),avecBandeau:true,disposition:'reportage',couleur:'foret',debut:today()}:vide());
      });
      choix.append(element('strong','',titre),aide(description));zone.append(choix);
    }
  };
  async function charger() {
    const n=++dernierChargement;
    $('ev-actualiser').disabled=true;
    try {
      const [data,seances]=await Promise.all([
        requete('encarts').then(r=>r.json()),
        fetch('/data/programme.json',{cache:'no-store',credentials:'omit'}).then(r=>r.json()).catch(()=>[]),
        modeles.size?null:chargerModeles()
      ]);
      if (n!==dernierChargement) return;
      programme=CineSeances.upcoming(seances);
      appliquer(data);
      alerte();
    } catch (e) { enLigne=false;alerte(e.message); }
    finally { $('ev-actualiser').disabled=false; }
    selectionner(ficheDe(id)?id:[...brouillons.keys(),...partages.keys(),...modeles.keys()].find(ficheDe));
    $('ev-creer').disabled=!local;
  }
  $('ev-actualiser').onclick=charger;
  if (location.hostname==='127.0.0.1') {
    const essai=element('span','ev-essai','Essai local');
    $('compte').before(essai);
  }
  async function demarrer() {
    vue('liste');
    await ouvrirBase();
    const anciens=await transaction('readonly',s=>s.getAll());
    for (const d of anciens) {
      brouillons.set(d.id,d);
      for (const [k,v] of Object.entries(d.photos)) {
        fichiers.set(k,v);
        urls.set(k,URL.createObjectURL(v));
      }
    }
    await charger();
  }
  demarrer().catch(()=>alerte('Impossible d’ouvrir les brouillons locaux. Recharge la page ou vérifie le stockage du navigateur.'));
})();
