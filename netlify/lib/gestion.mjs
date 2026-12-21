import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { partager } from './partage.mjs';
import { publication } from './publication.mjs';
import { gererEvenements } from './evenements.mjs';
import { administration, administrateur, autorise, invitationPour, normaliserEmail } from './administration.mjs';
export { invitationPour };

const derive = promisify(scrypt);
const origine = 'https://cinecarbonne.fr';
const cookie = '__Host-ccgestion';
const duree = 4 * 60 * 60;
const alea = () => randomBytes(32).toString('base64url');
const empreinte = valeur => createHash('sha256').update(valeur).digest('hex');
const deriveCle = (mot, sel) => derive(mot, sel, 32, { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 });
const entetes = {
  'Cache-Control': 'private, no-store',
  'Netlify-CDN-Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob: https:; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'"
};
function reponse(status, corps = null, type = 'text/plain', extra = {}) {
  return new Response(corps, { status, headers: { ...entetes, 'Content-Type': type + '; charset=utf-8', ...extra } });
}
function sessionCookie(valeur, secondes) {
  return reponse(204, null, 'text/plain', {
    'Set-Cookie': cookie + '=' + valeur + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + secondes
  });
}

async function session(req, { store, invitations }) {
  const valeur = (req.headers.get('cookie') || '').split(';').map(s => s.trim())
    .find(s => s.startsWith(cookie + '='))?.slice(cookie.length + 1);
  if (!/^[a-f0-9]{64}\.[\w-]{43}$/.test(valeur || '')) return null;
  const [id, jeton] = valeur.split('.');
  const cle = 'comptes/' + id;
  const etat = await store().getWithMetadata(cle, { type: 'json' });
  const compte = etat?.data;
  if (!autorise(invitations, compte) || !compte.session || compte.session.fin <= Date.now() ||
      compte.session.preuve !== empreinte(jeton)) return null;
  return { compte, cle, etag: etat.etag };
}

// Un seul navigateur connecté à la fois par compte pour cet essai.
// Aucun mot de passe, code d'invitation ou jeton de session en clair dans le stockage.
export function acces(options) {
  return async req => {
    const url = new URL(req.url);
    if (url.origin !== origine || url.pathname !== '/api/gestion' || req.headers.get('origin') !== origine) return reponse(403);
    if (req.method !== 'POST') return reponse(405);
    if (req.headers.get('content-type')?.split(';')[0] !== 'application/json') return reponse(415);
    if (Number(req.headers.get('content-length')) > 4096) return reponse(413);
    try {
      const body = await req.text();
      if (body.length > 4096) return reponse(413);
      const donnees = JSON.parse(body);
      const { action, mot, code } = donnees || {};
      if (action === 'sortir') {
        const s = await session(req, options);
        if (s) await options.store().setJSON(s.cle, { ...s.compte, session: null }, { onlyIfMatch: s.etag });
        return sessionCookie('', 0);
      }
      if (!['activer', 'entrer'].includes(action)) return reponse(400);
      const email = normaliserEmail(donnees.email);
      if (!email || typeof mot !== 'string' || mot.length > 256 || [...mot].length < 15) return reponse(400);
      const id = empreinte(email);
      const cle = 'comptes/' + id;
      const db = options.store();
      let compte, condition;
      if (action === 'activer') {
        if (typeof code !== 'string' || !/^[\w-]{43}$/.test(code)) return reponse(403);
        const invitation = invitationPour(email, code);
        const etat = await db.getWithMetadata(cle, { type:'json' });
        const invitationGeree = etat?.data?.statut === 'invite';
        if (etat) {
          if (etat.data.invitation !== invitation) return reponse(403);
          if (!invitationGeree) return reponse(409);
          if (!(Date.parse(etat.data.fin) > Date.now())) return reponse(403);
          if (!etat.etag) return reponse(503);
        } else if (!options.invitations.some(i => i.id === invitation && Date.parse(i.fin) > Date.now())) {
          return reponse(403);
        }
        const sel = alea();
        const secret = (await deriveCle(mot, sel)).toString('hex');
        compte = { email, invitation, sel, secret, espace: alea() };
        if (invitationGeree) compte.statut = 'actif';
        condition = etat ? { onlyIfMatch:etat.etag } : { onlyIfNew:true };
      } else {
        const etat = await db.getWithMetadata(cle, { type: 'json' });
        compte = etat?.data;
        const essai = await deriveCle(mot, compte?.sel || alea());
        if (!autorise(options.invitations, compte) || !timingSafeEqual(essai, Buffer.from(compte.secret, 'hex'))) return reponse(401);
        condition = { onlyIfMatch: etat.etag };
      }
      const jeton = alea();
      compte.session = { preuve: empreinte(jeton), fin: Date.now() + duree * 1000 };
      const enregistrement = await db.setJSON(cle, compte, condition);
      if (!enregistrement.modified) return reponse(409);
      return sessionCookie(id + '.' + jeton, duree);
    } catch (e) {
      return reponse(e instanceof SyntaxError ? 400 : 503);
    }
  };
}

const communs = new Set(['gestion.css', 'connexion.css', 'connexion.js']);
const prives = new Set(['edition.css', 'edition.js', 'local.js', 'gestion.js', 'session.js', 'partage.js', 'publication.js', 'publication.css']);
export function pages(options) {
  return async req => {
    const url = new URL(req.url);
    if (url.origin !== origine || !/^\/gestion(?:\/|$)/.test(url.pathname)) return reponse(404);
    const nom = url.pathname.slice('/gestion/'.length).replace(/\/$/, '');
    const evenement = nom === 'encarts' || nom === 'illustration' || nom.startsWith('illustration/');
    if (evenement || nom === 'administration' || nom === 'publication' || nom === 'partages' || nom === 'image' || nom.startsWith('image/')) {
      if (!['GET', 'POST'].includes(req.method)) return reponse(405);
      if (req.method === 'POST' && req.headers.get('origin') !== origine) return reponse(403);
      try {
        const s = await session(req, options);
        if (!s) return reponse(401);
        if ((nom === 'encarts' || nom === 'administration' || nom === 'publication' || nom === 'partages' || req.method === 'POST') && req.headers.get('x-espace') !== s.compte.espace) return reponse(403);
        if (evenement) return await gererEvenements(req,nom,options,s.compte.espace,reponse);
        if (nom === 'administration') return await administration(req,options,s,reponse);
        if (nom === 'publication') {
          // Chaque invitation active donne le droit de publier et de revenir au dernier état.
          return await publication(req,options,autorise(options.invitations,s.compte),reponse);
        }
        return await partager(req, nom, options, s.compte.espace, reponse);
      } catch {
        return reponse(503);
      }
    }
    if (!['GET', 'HEAD'].includes(req.method)) return reponse(405);
    if (nom === 'index.html') return reponse(404);
    const fichier = async (nom, compte) => {
      const type = nom.endsWith('.html') ? 'text/html' : nom.endsWith('.js') ? 'text/javascript' : 'text/css';
      let contenu = await options.lire(nom);
      if (compte) {
        const ev = url.pathname.replace(/\/$/,'') === '/gestion/evenements';
        if (ev) {
          contenu = contenu.replace('Programme · Gestion','Événements · Gestion')
            .replace(/<!--PROGRAMME-->[\s\S]*?<!--FIN-PROGRAMME-->/g,'')
            .replace('<!--OUTILS-->', '<link rel="stylesheet" href="/css/encarts.css?v=1"><link rel="stylesheet" href="/gestion/evenements.css"><script defer src="/js/fiche-evenement.js?v=1"></script><script defer src="/js/encarts.js?v=1"></script><script defer src="/gestion/evenements.js"></script>');
          contenu = contenu.replace('<!--EVENEMENTS-->',await options.lire('evenements.html'));
        }
        contenu = contenu.replaceAll('%%RUBRIQUE%%',ev ? 'Événements' : 'Programme')
          .replace('%%P%%',ev ? 'false' : 'page').replace('%%E%%',ev ? 'page' : 'false');
        const admin = administrateur(options.invitations,compte);
        contenu = contenu.replace(/<!--ADMIN-->([\s\S]*?)<!--FIN-ADMIN-->/g, admin ? '$1' : '');
        contenu = contenu.replace('%%ESPACE%%', compte.espace)
          .replace('%%DUREE%%', String(Math.max(0, compte.session.fin - Date.now())))
          .replace('%%EMAIL%%', compte.email);
      }
      return reponse(200, req.method === 'HEAD' ? null : contenu, type);
    };
    try {
      if (communs.has(nom)) return await fichier(nom);
      if (nom === 'invitation') return await fichier('connexion.html');
      const reserve = nom === 'administration.js' || nom === 'administration.css';
      if (nom && nom !== 'session' && !prives.has(nom) && !reserve && !['evenements','evenements.js','evenements.css'].includes(nom)) return reponse(404);
      const s = await session(req, options);
      if (!nom || nom === 'evenements') return s ? await fichier('index.html', s.compte) : await fichier('connexion.html');
      if (!s) return reponse(401);
      if (reserve && !administrateur(options.invitations,s.compte)) return reponse(403);
      if (nom === 'session') return reponse(200, s.compte.espace);
      return await fichier(nom);
    } catch {
      return reponse(503, 'Gestion indisponible. Réessaie dans quelques instants.');
    }
  };
}
