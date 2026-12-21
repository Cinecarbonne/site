import { randomUUID } from 'node:crypto';
import calendrier from '../../js/seances.js';

// Un seul document pour appliquer en une fois une correction à plusieurs séances.
// Les images sont séparées et ne deviennent lisibles qu'après validation du lot.
export const cleEquipe = 'equipe/validations-v1';
const limiteImage = 2500000;
const formeId = '[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}';
const identifiantImage = new RegExp('^image/(' + formeId + ')$');
const nouvelle = new RegExp('^nouvelle-' + formeId + '$');
const champs = new Set(('datetime_local date heure titre titre_original realisateur acteurs_principaux genres duree_min annee pays version tarif recompenses categorie commentaire age_min synopsis affiche_url trailer_url tmdb_id imdb_id allocine_url').split(' '));
const champsCourt = new Set(['code','titre','genre','duree','texte','credit']);

// Même identité de départ que la liste du navigateur, y compris après un changement d'horaire.
export function cleSource(s) {
  const titre = s.titre.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/œ/g,'oe').replace(/[^\p{L}\d]+/gu,' ').trim();
  const film = s.allocine_url ? s.allocine_url.trim().split(/[?#]/)[0] : s.tmdb_id ? 'tmdb-' + s.tmdb_id :
    s.imdb_id ? 'imdb-' + s.imdb_id : JSON.stringify([titre,s.annee,s.realisateur]);
  return JSON.stringify([film,s.date,s.heure,s.version]);
}
function lien(v) {
  if (typeof v !== 'string' || !/^https:\/\//i.test(v) || v.length > 4096) return false;
  try {
    const u = new URL(v);
    return !u.username && !u.password;
  } catch { return false; }
}
function image(v, ids) {
  if (lien(v)) return true;
  if (typeof v !== 'string' || !v.startsWith('/gestion/')) return false;
  const id = identifiantImage.exec(v.slice('/gestion/'.length))?.[1];
  if (!id) return false;
  ids.add(id);
  return true;
}
export function valide(s, ids) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return false;
  for (const [k,v] of Object.entries(s)) {
    if (k === 'backdrops' || k === 'courts_metrages') continue;
    if (!champs.has(k) || typeof v !== 'string' || v.length > 30000) return false;
  }
  if (!calendrier.valid(s) || s.date < calendrier.today() || !s.titre?.trim() || !s.synopsis?.trim() ||
      !['VO','VF','VOST'].includes(s.version) || !image(s.affiche_url,ids) ||
      (s.duree_min && !/^[1-9]\d{0,3}$/.test(s.duree_min)) ||
      (s.trailer_url && !lien(s.trailer_url)) || (s.allocine_url && !lien(s.allocine_url))) return false;
  if (!Array.isArray(s.backdrops) || s.backdrops.length > 80 || !s.backdrops.every(v => image(v,ids))) return false;
  return Array.isArray(s.courts_metrages) && s.courts_metrages.length <= 60 &&
    s.courts_metrages.every(c => c && typeof c === 'object' &&
      Object.entries(c).every(([k,v]) => champsCourt.has(k) && typeof v === 'string') && (c.texte?.trim() || c.titre?.trim()));
}
export function occupe(futur, id) {
  const debut = s => Date.parse(s.date + 'T' + s.heure + ':00Z') / 60000;
  const fin = s => debut(s) + Math.max(1, Number(s.duree_min) || 0);
  const s = futur.get(id);
  for (const [autre, x] of futur) {
    if (autre !== id && debut(s) < fin(x) && debut(x) < fin(s)) return true;
  }
  return false;
}
export async function ajouterImage(req, db, espace, reponse, chemin = '/gestion/image/') {
  const type = req.headers.get('content-type');
  if (!['image/webp','image/jpeg'].includes(type)) return reponse(415);
  if (Number(req.headers.get('content-length')) > limiteImage) return reponse(413);
  const octets = await req.arrayBuffer();
  if (octets.byteLength > limiteImage) return reponse(413);
  const prefixe = Buffer.from(octets).subarray(0,16).toString('latin1');
  if (type === 'image/webp' ? !/^RIFF[\s\S]{4}WEBPVP8/.test(prefixe) : !prefixe.startsWith('\xff\xd8\xff')) return reponse(415);
  const id = randomUUID();
  const resultat = await db.set('images/' + id, octets, { onlyIfNew:true, metadata:{ espace, type } });
  return resultat.modified ? reponse(201,chemin + id) : reponse(503);
}
export async function partager(req, nom, options, espace, reponse) {
  const db = options.store();
  if (nom === 'image' && req.method === 'POST') return ajouterImage(req,db,espace,reponse);
  const imageId = identifiantImage.exec(nom)?.[1];
  if (nom !== 'partages' && !(imageId && req.method === 'GET')) return reponse(404);
  const avant = await db.getWithMetadata(cleEquipe,{type:'json'});
  const { seances = [], photos = [] } = avant?.data || {};
  if (imageId) {
    if (!photos.includes(imageId)) return reponse(404);
    const fichier = await db.getWithMetadata('images/' + imageId,{type:'arrayBuffer'});
    if (!fichier) return reponse(404);
    return new Response(fichier.data, {headers:{
      'Content-Type':fichier.metadata.type, 'Cache-Control':'private, no-store', 'Netlify-CDN-Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff', 'X-Robots-Tag':'noindex', 'Cross-Origin-Resource-Policy':'same-origin',
      'Content-Security-Policy':"default-src 'none'; sandbox"
    }});
  }
  if (req.method === 'GET') return reponse(200,JSON.stringify(seances),'application/json');
  if (req.headers.get('content-type') !== 'application/json') return reponse(415);
  if (Number(req.headers.get('content-length')) > 600000) return reponse(413);
  let lot;
  try { lot = await req.json(); } catch { return reponse(400); }
  if (!Array.isArray(lot) || !lot.length || lot.length > 80 || Buffer.byteLength(JSON.stringify(lot)) > 600000) return reponse(400);
  const source = new Map((await options.programme()).map(s => [cleSource(s),s]));
  const futur = new Map(source);
  const corrections = new Map(seances.map(s => [s.id,s]));
  for (const { id, valide } of seances) futur.set(id,valide);
  const modifiees = new Set();
  const images = new Set();
  for (const ligne of lot) {
    const { id, revision, fiche } = ligne || {};
    if (typeof id !== 'string' || modifiees.has(id) || !valide(fiche,images)) return reponse(422);
    const courante = corrections.get(id);
    if ((!source.has(id) && !nouvelle.test(id)) || (courante?.revision || null) !== revision) return reponse(409);
    modifiees.add(id);
    futur.set(id,fiche);
    corrections.set(id,{ id, revision:randomUUID(), valide:fiche, original:source.get(id) || null });
  }
  for (const id of modifiees) if (occupe(futur,id)) return reponse(409,'horaire');
  const publicsEquipe = new Set(photos);
  for (const id of images) {
    if (publicsEquipe.has(id)) continue;
    const fichier = await db.getMetadata('images/' + id);
    if (fichier?.metadata?.espace !== espace) return reponse(422);
    publicsEquipe.add(id);
  }
  const suivant = {seances:[...corrections.values()], photos:[...publicsEquipe]};
  if (Buffer.byteLength(JSON.stringify(suivant)) > 3000000) return reponse(413);
  const resultat = await db.setJSON(cleEquipe, suivant, avant ? {onlyIfMatch:avant.etag} : {onlyIfNew:true});
  if (!resultat.modified) return reponse(409);
  return reponse(200,JSON.stringify(suivant.seances),'application/json');
}
