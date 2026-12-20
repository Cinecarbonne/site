import { randomUUID, createHash } from 'node:crypto';
import calendrier from '../../js/seances.js';
import { cleEquipe, valide } from './partage.mjs';
import { assembler, cleDiffusion, empreinte, indexSource, racineImages, listeImages } from './programme-public.mjs';

const initial = { version:'initiale', corrections:[] };
const maxLot = 80;
const lotValide = lot => Array.isArray(lot) && lot.length > 0 && lot.length <= maxLot &&
  lot.every(l => l && typeof l.id === 'string') && new Set(lot.map(l => l.id)).size === lot.length;

function urlExterne(v) {
  if (!v) return true;
  try {
    const url = new URL(v);
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    if (['www.cinecarbonne.fr','cinecarbonne.fr'].includes(url.hostname) &&
        /^\/(?:gestion|api|\.netlify|data\/medias-programme)(?:\/|$)/i.test(decodeURIComponent(url.pathname))) return false;
    return true;
  } catch { return false; }
}

// Le navigateur transmet seulement l'identité des validations relues. La fiche
// et les fichiers proviennent exclusivement du stockage de l'équipe.
function controle(d, photos) {
  const images = new Set();
  if (!valide(d.valide,images)) return false;
  const s = d.valide;
  if (s.annee && !/^\d{4}$/.test(s.annee) && !calendrier.valid({date:s.annee,heure:'00:00'})) return false;
  if ((s.tmdb_id && !/^\d+$/.test(s.tmdb_id)) || (s.imdb_id && !/^tt\d+$/.test(s.imdb_id))) return false;
  if (![s.allocine_url,s.trailer_url,...listeImages(s).filter(u => !u.startsWith('/gestion/image/'))].every(urlExterne)) return false;
  return [...images].every(id => photos.has(id));
}

async function copierImage(v, prives, publics, deja) {
  if (!v.startsWith('/gestion/image/')) return v;
  if (deja.has(v)) return deja.get(v);
  const image = await prives.getWithMetadata('images/'+v.slice('/gestion/image/'.length),{type:'arrayBuffer'});
  if (!image || !['image/webp','image/jpeg'].includes(image.metadata.type)) throw new Error('Image manquante');
  const nom = createHash('sha256').update(new Uint8Array(image.data)).digest('hex');
  await publics.set('medias/'+nom,image.data,{onlyIfNew:true,metadata:{type:image.metadata.type}});
  deja.set(v,racineImages + nom);
  return deja.get(v);
}
async function preparerFiche(s, prives, publics, deja) {
  const copie = { ...s, affiche_url:await copierImage(s.affiche_url,prives,publics,deja), backdrops:[] };
  for (const v of s.backdrops) copie.backdrops.push(await copierImage(v,prives,publics,deja));
  return copie;
}

// Retrouver la copie d'équipe pour comparer les photos et revoir une image
// retirée du site. Le stockage de diffusion ne reçoit aucun lien privé.
function mediasPrives(s) {
  const refs = {};
  for (const [i,url] of listeImages(s).entries()) {
    if (url.startsWith('/gestion/image/')) refs[i] = empreinte(url);
  }
  return refs;
}
async function bilan(source, etat, droit, options) {
  const base = empreinte(source);
  const {actifs,ecartes} = assembler(source,etat.corrections);
  const correspondance = new Map();
  if ([...actifs.values(),...(etat.precedente?.corrections || [])].some(c => c.medias && Object.keys(c.medias).length)) {
    const equipe = await options.store().get(cleEquipe,{type:'json'});
    for (const id of equipe?.photos || []) {
      const url = '/gestion/image/'+id;
      correspondance.set(empreinte(url),url);
    }
  }
  const apercu = (c,fiche) => {
    if (!fiche || !c?.medias) return fiche;
    const [affiche_url,...backdrops] = listeImages(fiche).map((v,i)=>correspondance.get(c.medias[i]) || v);
    return {...fiche,affiche_url,backdrops};
  };
  let retour = null;
  if (droit && etat.precedente?.base === base) {
    const precedent = assembler(source,etat.precedente.corrections);
    retour = { date:etat.date, lignes:etat.touches.map(id => ({
      id, fiche:apercu(precedent.actifs.get(id),precedent.lignes.get(id)) || null
    })) };
  }
  const apercus = [...actifs.values()].map(c => ({
    id:c.id,revision:c.revision,retire:c.retire,fiche:apercu(c,c.fiche)
  }));
  return {source,base,version:etat.version,droit,actifs:apercus,ecartes:[...ecartes],retour};
}

export async function publication(req,options,droit,reponse) {
  const ecriture = req.method === 'POST';
  if (ecriture && !droit) return reponse(403);
  if (ecriture && req.headers.get('content-type') !== 'application/json') return reponse(415);
  const db = options.diffusion();
  const [source,enCours] = await Promise.all([options.programme(),db.getWithMetadata(cleDiffusion,{type:'json'})]);
  const etat = enCours?.data || initial;
  const resultat = async courant => reponse(200,JSON.stringify(await bilan(source,courant,droit,options)),'application/json');
  if (!ecriture) return resultat(etat);
  if (Number(req.headers.get('content-length')) > 100000) return reponse(413);
  let demande;
  try { demande = await req.json(); } catch { return reponse(400); }
  const { action, version, base, lot, confirmation } = demande || {};
  if (confirmation !== true || !['publier','retirer','retablir','annuler'].includes(action)) return reponse(400);
  if (version !== etat.version || base !== empreinte(source)) return reponse(409,'actualiser');
  const debut = assembler(source,etat.corrections);
  const origine = indexSource(source);
  const corrections = new Map(debut.actifs);
  const suivant = {version:randomUUID(),date:new Date().toISOString()};
  if (action === 'annuler') {
    if (!etat.precedente || etat.precedente.base !== base) return reponse(409,'actualiser');
    suivant.corrections = etat.precedente.corrections;
  } else {
    if (!lotValide(lot)) return reponse(400);
    suivant.touches = lot.map(l => l.id);
    suivant.precedente = {base,corrections:[...debut.actifs.values()]};
    if (action === 'publier') {
      const prives = options.store();
      const partage = await prives.getWithMetadata(cleEquipe,{type:'json'});
      const equipe = new Map((partage?.data.seances || []).map(d => [d.id,d]));
      const photos = new Set(partage?.data.photos || []);
      for (const {id,revision} of lot) {
        const d = equipe.get(id);
        if (!d || d.revision !== revision || empreinte(d.original) !== empreinte(origine.get(id) || null)) return reponse(409,'actualiser');
        if (!controle(d,photos) || corrections.get(id)?.retire || corrections.get(id)?.revision === revision) return reponse(422);
      }
      const deja = new Map();
      for (const {id,revision} of lot) {
        const seance = equipe.get(id).valide;
        const fiche = await preparerFiche(seance,prives,db,deja);
        corrections.set(id,{id,revision,base:empreinte(origine.get(id) || null),fiche,medias:mediasPrives(seance)});
      }
      if ((await prives.getWithMetadata(cleEquipe,{type:'json'}))?.etag !== partage.etag) return reponse(409,'actualiser');
    } else {
      for (const {id} of lot) {
        const c = corrections.get(id);
        const fiche = c?.fiche || origine.get(id);
        if (!fiche || fiche.date < calendrier.today()) return reponse(409,'actualiser');
        if (action === 'retirer' && !c?.retire) {
          corrections.set(id,{id,base:empreinte(origine.get(id) || null),...c,retire:true});
        } else if (action === 'retablir' && c?.retire) {
          if (c.fiche) corrections.set(id,{...c,retire:false});
          else corrections.delete(id);
        } else return reponse(409,'actualiser');
      }
    }
    suivant.corrections = [...corrections.values()];
    const futur = assembler(source,suivant.corrections);
    if (futur.ecartes.size) return reponse(409,'horaire');
    if (!calendrier.upcoming(futur.programme).length) return reponse(422,'vide');
    if (Buffer.byteLength(JSON.stringify(futur.programme)) > 3000000) return reponse(413);
  }
  // La sauvegarde et le changement public ont lieu dans la même écriture conditionnelle.
  const ecrit = await db.setJSON(cleDiffusion,suivant,enCours ? {onlyIfMatch:enCours.etag} : {onlyIfNew:true});
  return ecrit.modified ? resultat(suivant) : reponse(409,'actualiser');
}
