import { createHash } from 'node:crypto';
import { cleSource, occupe } from './partage.mjs';

export const cleDiffusion = 'etat-v1';
export const racineImages = 'https://cinecarbonne.fr/data/medias-programme/';
export const empreinte = valeur => createHash('sha256').update(JSON.stringify(valeur)).digest('hex');
export const listeImages = s => [s.affiche_url,...(s.backdrops || [])];
export const indexSource = source => new Map(source.map(s => [cleSource(s),s]));

// Les lignes du générateur restent intactes. Une correction devenue ambiguë est
// mise de côté plutôt que de réintroduire une ancienne séance ou un doublon.
export function assembler(source, corrections = []) {
  const initial = indexSource(source);
  if (initial.size !== source.length) throw new Error('Séance non unique');
  const actifs = new Map(), ecartes = new Set();
  for (const c of corrections) {
    if (c.base !== empreinte(initial.get(c.id) || null)) ecartes.add(c.id);
    else actifs.set(c.id,c);
  }
  const lignes = new Map(initial);
  for (const [id,c] of actifs) {
    if (c.retire) lignes.delete(id);
    else lignes.set(id,c.fiche);
  }
  // Le retour à une heure d'origine peut lui-même libérer ou réoccuper un créneau.
  let retrait;
  do {
    retrait = false;
    for (const [id,c] of actifs) {
      if (c.retire || !occupe(lignes,id)) continue;
      actifs.delete(id);
      ecartes.add(id);
      if (initial.has(id)) lignes.set(id,initial.get(id));
      else lignes.delete(id);
      retrait = true;
    }
  } while (retrait);
  const programme = actifs.size ? [...lignes.values()].sort((a,b) =>
    (a.date+a.heure).localeCompare(b.date+b.heure)) : source;
  return { programme, lignes, actifs, ecartes };
}

const entetes = {
  'Content-Type':'application/json; charset=utf-8',
  'Cache-Control':'no-store',
  'Netlify-CDN-Cache-Control':'no-store',
  'X-Content-Type-Options':'nosniff'
};
export function lecturePublique({ lire, diffusion }) {
  return async req => {
    const chemin = new URL(req.url).pathname;
    const liste = chemin === '/data/programme.json';
    const image = /^\/data\/medias-programme\/([0-9a-f]{64})$/.exec(chemin)?.[1];
    if (!liste && !image) return new Response(null,{status:404});
    if (!['GET','HEAD'].includes(req.method)) return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
    const brut = await lire();
    const repondre = (corps,headers) => new Response(req.method === 'HEAD' ? null : corps,{headers});
    try {
      const db = diffusion();
      const etat = await db.get(cleDiffusion,{type:'json'});
      const { programme, actifs } = assembler(JSON.parse(brut),etat?.corrections);
      if (liste) {
        return repondre(actifs.size ? JSON.stringify(programme) : brut,
          {...entetes,'X-Programme-Version':etat?.version || 'initiale'});
      }
      if (![...actifs.values()].some(c => !c.retire && listeImages(c.fiche).includes(racineImages + image))) {
        return new Response(null,{status:404,headers:entetes});
      }
      const fichier = await db.getWithMetadata('medias/'+image,{type:'arrayBuffer'});
      if (!fichier || !['image/webp','image/jpeg'].includes(fichier.metadata.type)) return new Response(null,{status:404});
      return repondre(fichier.data,{...entetes,'Content-Type':fichier.metadata.type,
        'Cache-Control':'public, max-age=300','Content-Security-Policy':"default-src 'none'; sandbox"});
    } catch {
      // Même si le stockage est indisponible, le programme automatique reste consultable.
      if (liste) return repondre(brut,{...entetes,'X-Programme-Version':'secours'});
      return new Response(null,{status:503,headers:entetes});
    }
  };
}
