import { randomUUID } from 'node:crypto';
import calendrier from '../../js/seances.js';
import fiche from '../../js/fiche-evenement.js';
import { ajouterImage } from './partage.mjs';

const cle = 'encarts-v1';
const init = {lignes:[]};
const types = ['image/webp','image/jpeg'];
const fichiers = f => f ? fiche.images(f).map(fiche.media).filter(Boolean) : [];
const historiques = ['les-chemins-de-nos-vies','recrutement'];
const identifiant = id => typeof id === 'string' && (historiques.includes(id) ||
  (id.startsWith('evenement-') && fiche.media('fichier:' + id.slice(10))));
const etat = async db => (await db.get(cle,{type:'json'})) || init;

async function servir(db,id,privee) {
  const photo = await db.getWithMetadata('images/'+id,{type:'arrayBuffer'});
  if (!photo || !types.includes(photo.metadata.type)) return new Response(null,{status:404});
  return new Response(photo.data,{headers:{
    'Content-Type':photo.metadata.type,'Cache-Control':privee ? 'private, no-store' : 'public, max-age=120',
    'Netlify-CDN-Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; sandbox",
    'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'
  }});
}
export async function gererEvenements(req,nom,options,espace,reponse) {
  const db = options.evenements();
  const json = objet=>reponse(200,JSON.stringify(objet),'application/json');
  if (nom === 'illustration' && req.method === 'POST') return ajouterImage(req,db,espace,reponse,'fichier:');
  if (nom.startsWith('illustration/') && req.method === 'GET') {
    const id = fiche.media('fichier:'+nom.slice(13));
    if (!id) return reponse(404);
    const {lignes} = await etat(db);
    if (!lignes.some(l=>[l.partage,l.publication?.fiche,l.avant?.fiche].some(f=>fichiers(f).includes(id)))) return reponse(404);
    return servir(db,id,true);
  }
  if (nom !== 'encarts') return reponse(405);
  if (req.method === 'GET') return json(await etat(db));
  if (req.headers.get('content-type') !== 'application/json') return reponse(415);
  if (Number(req.headers.get('content-length')) > 120000) return reponse(413);
  const texte = await req.text();
  if (Buffer.byteLength(texte)>120000) return reponse(413);
  let demande;
  try { demande = JSON.parse(texte); } catch { return reponse(400); }
  const {id,action,version,contenu,confirmation} = demande || {};
  if (!identifiant(id) || confirmation !== true) return reponse(400);
  const precedent = await db.getWithMetadata(cle,{type:'json'});
  const lignes = precedent?.data.lignes || [];
  const ligne = lignes.find(x=>x.id===id);
  if ((ligne?.version || null) !== version || (precedent && !precedent.etag)) return reponse(409);
  const suite = {...ligne,id,version:randomUUID()};
  if (action === 'partager') {
    const message = fiche.erreur(contenu);
    if (message) return reponse(422,message);
    if (!contenu.avecBandeau) contenu.bandeau = {titre:'',surtitre:'',sousTitre:'',src:''};
    const connus = new Set(lignes.flatMap(l=>[l.partage,l.publication?.fiche,l.avant?.fiche].flatMap(fichiers)));
    for (const media of new Set(fichiers(contenu))) {
      if (connus.has(media)) continue;
      const image = await db.getMetadata('images/'+media);
      if (image?.metadata?.espace !== espace || !types.includes(image.metadata.type)) return reponse(422,'Une photo est indisponible.');
    }
    suite.partage = contenu;
    suite.revision = randomUUID();
  } else if (action === 'annuler' && ligne?.avant) {
    suite.publication = ligne.avant;
    delete suite.avant;
  } else {
    suite.avant = ligne?.publication || {mode:'original'};
    if (action === 'publier' && ligne?.partage && ligne.revision !== ligne.publication?.revision) {
      suite.publication = {mode:'publie',fiche:ligne.partage,revision:ligne.revision};
    } else if (action === 'retirer' && suite.avant.mode !== 'retire' &&
        (suite.avant.mode === 'publie' || historiques.includes(id))) suite.publication = {mode:'retire'};
    else if (action === 'original' && historiques.includes(id) && suite.avant.mode !== 'original') suite.publication = {mode:'original'};
    else return reponse(400);
  }
  const suivant = {lignes:ligne ? lignes.map(x=>x.id===id ? suite : x) : [suite,...lignes]};
  if (Buffer.byteLength(JSON.stringify(suivant)) > 3000000) return reponse(413);
  const r = await db.setJSON(cle,suivant,precedent ? {onlyIfMatch:precedent.etag} : {onlyIfNew:true});
  return r.modified ? json(suivant) : reponse(409);
}

// Seule la version explicitement publiée sort du stockage. Un encart historique
// masqué garde son emplacement dans le HTML pour une restauration à l'identique.
export function lireEvenements(store) {
  return async req => {
    const chemin = new URL(req.url).pathname;
    if (!['GET','HEAD'].includes(req.method)) return new Response(null,{status:405});
    const flux = chemin === '/data/evenements.json';
    const media = chemin.startsWith('/data/medias-evenements/') && fiche.media('fichier:'+chemin.split('/').pop());
    if (!flux && !media) return new Response(null,{status:404});
    const headers = {'Cache-Control':'no-store','Netlify-CDN-Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8'};
    try {
      const db = store(), jour = calendrier.today();
      const {lignes} = await etat(db);
      const encarts = [];
      for (const {id,publication:p} of lignes) {
        if (!p || p.mode === 'original') continue;
        if (p.mode === 'publie' && fiche.actif(p.fiche,jour)) encarts.push({id,fiche:p.fiche});
        else if (historiques.includes(id)) encarts.push({id,fiche:null});
      }
      if (flux) return new Response(req.method === 'HEAD' ? null : JSON.stringify({jour,encarts}),{headers});
      if (!encarts.some(e=>fichiers(e.fiche).includes(media))) return new Response(null,{status:404,headers});
      return await servir(db,media,false);
    } catch { return new Response(null,{status:503,headers}); }
  };
}
