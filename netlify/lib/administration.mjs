import { createHash, randomBytes } from 'node:crypto';

const dureeInvitation = 7 * 24 * 60 * 60 * 1000;
const empreinte = valeur => createHash('sha256').update(valeur).digest('hex');
export const invitationPour = (email, code) => empreinte(email + '\n' + code);
export const cleCompte = email => 'comptes/' + empreinte(email);
export const normaliserEmail = valeur => {
  const email = typeof valeur === 'string' ? valeur.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) return '';
  return email;
};

// Les deux comptes historiques restent liés à leur invitation initiale. Un compte
// créé via l'interface ne peut jamais recevoir le rôle d'administration.
export function administrateur(invitations, compte) {
  return !!compte && !compte.statut && invitations.some(i => i.administrateur === true && i.id === compte.invitation);
}
export function autorise(invitations, compte) {
  if (!compte?.secret) return false;
  if (compte.statut) return compte.statut === 'actif';
  return invitations.some(i => i.id === compte.invitation);
}

function fiche(invitations, etat) {
  const c = etat?.data;
  if (!c?.email) return null;
  const moi = administrateur(invitations,c);
  // Une connexion renouvelle la session sans changer les droits affichés.
  const revision = empreinte((c.statut || 'initial') + '\n' + c.invitation);
  if (autorise(invitations,c)) return {email:c.email,statut:'actif',moi,revision};
  if (c.statut !== 'invite') return null;
  return {email:c.email,statut:Date.parse(c.fin) > Date.now() ? 'invite' : 'expire',fin:c.fin,revision};
}

// Le lien complet n'existe que dans la réponse à sa création. L'état de
// l'invitation et le compte occupent la même clé, avec écriture conditionnelle.
export async function administration(req,options,session,reponse) {
  const { invitations } = options;
  if (!administrateur(invitations,session.compte)) return reponse(403);
  const db = options.store();
  const json = objet => reponse(200,JSON.stringify(objet),'application/json');
  if (req.method === 'GET') {
    const {blobs} = await db.list({prefix:'comptes/'});
    const lignes = await Promise.all(blobs.filter(b=>/^comptes\/[a-f0-9]{64}$/.test(b.key))
      .map(async b=>fiche(invitations,await db.getWithMetadata(b.key,{type:'json'}))));
    return json(lignes.filter(Boolean));
  }
  if (req.method !== 'POST') return reponse(405);
  if (req.headers.get('content-type')?.split(';')[0] !== 'application/json') return reponse(415);
  if (Number(req.headers.get('content-length')) > 2048) return reponse(413);
  const brut = await req.text();
  if (brut.length > 2048) return reponse(413);
  let demande;
  try { demande = JSON.parse(brut); } catch { return reponse(400); }
  const {action,revision,confirmation} = demande || {};
  const email = normaliserEmail(demande?.email);
  if (!email || !['inviter','renouveler','retirer'].includes(action)) return reponse(400);
  const cle = cleCompte(email);
  if (cle === session.cle) return reponse(403);
  const avant = await db.getWithMetadata(cle,{type:'json'});
  const actuelle = fiche(invitations,avant);
  if (actuelle?.moi) return reponse(403);
  if (action === 'inviter') {
    if (avant && avant.data.statut !== 'retire') return reponse(409,'existe');
  } else {
    if (confirmation !== true) return reponse(400);
    if (!actuelle || revision !== actuelle.revision) return reponse(409,'actualiser');
    if (action === 'renouveler' && actuelle.statut === 'actif') return reponse(409,'actif');
  }
  if (avant && !avant.etag) return reponse(503);
  const condition = avant ? { onlyIfMatch:avant.etag } : { onlyIfNew:true };
  if (action === 'retirer') {
    // Garder uniquement un marqueur pour empêcher une ancienne activation,
    // y compris à partir d'une invitation historique encore datée comme valide.
    const resultat = await db.setJSON(cle,{statut:'retire'},condition);
    return resultat.modified ? json({retire:true}) : reponse(409,'actualiser');
  }
  const code = randomBytes(32).toString('base64url');
  const fin = new Date(Date.now()+dureeInvitation).toISOString();
  const etat = {email,statut:'invite',invitation:invitationPour(email,code),fin};
  const resultat = await db.setJSON(cle,etat,condition);
  if (!resultat.modified) return reponse(409,'actualiser');
  const lien = 'https://cinecarbonne.fr/gestion/invitation#' + new URLSearchParams({email,code});
  return json({lien,fin,fiche:fiche(invitations,{data:etat})});
}
