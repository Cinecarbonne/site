import { randomBytes, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { acces, pages, invitationPour } from '../../netlify/lib/gestion.mjs';
import { cleSource } from '../../netlify/lib/partage.mjs';

const origine = 'https://cinecarbonne.fr';
export function environnement(programme = []) {
  const valeurs = new Map();
  const comptes = ['compte1@example.org','compte2@example.org'].map(email => ({
    email, code: randomBytes(32).toString('base64url'), mot: randomBytes(24).toString('base64url')
  }));
  const invitations = comptes.map(c => ({ id: invitationPour(c.email, c.code), fin: new Date(Date.now()+3600000).toISOString() }));
  const db = {
    async list({prefix}) {
      return { blobs:[...valeurs.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key})) };
    },
    async get(cle) { return structuredClone(valeurs.get(cle)?.data ?? null); },
    async getMetadata(cle) {
      const {metadata,etag} = valeurs.get(cle) || {};
      return metadata ? {metadata,etag} : null;
    },
    async set(cle,data,{onlyIfNew,metadata}) {
      if (onlyIfNew && valeurs.has(cle)) return {modified:false};
      valeurs.set(cle,{data,etag:'1',metadata});
      return {modified:true};
    },
    async getWithMetadata(cle) { return structuredClone(valeurs.get(cle)); },
    async setJSON(cle,data,condition) {
      const ancien = valeurs.get(cle);
      if (condition.onlyIfNew ? ancien : ancien?.etag !== condition.onlyIfMatch) return { modified: false };
      valeurs.set(cle, { data: structuredClone(data), etag: String(Number(ancien?.etag || 0) + 1) });
      return { modified:true };
    }
  };
  const options = { store: () => db, diffusion:() => db, invitations, programme:async () => programme,
    lire: nom => readFile(new URL('../../netlify/gestion-ui/' + nom, import.meta.url), 'utf8') };
  const entree = acces(options);
  const page = pages(options);
  const post = (body, cookie = '', origin = origine) => entree(new Request(origine + '/api/gestion', {
    method:'POST', headers: {origin, cookie, 'content-type':'application/json'}, body:JSON.stringify(body)
  }));
  const get = (chemin = '', cookie = '') => page(new Request(origine + '/gestion/' + chemin, {headers:{cookie}}));
  return {comptes, invitations, valeurs, post, get, page, entree, options};
}

test('partage privé, vérification des images et de la révision, lot indivisible et accès séparés', async () => {
  const film = { titre:'Test',date:'2099-12-01',heure:'15:00',version:'VF',duree_min:'90',synopsis:'Première version',
    affiche_url:'https://example.org/image.jpg',backdrops:[],courts_metrages:[] };
  const bis = { ...film, heure:'18:00' };
  const {comptes,post,page,get} = environnement([film,bis]);
  const [a,b] = await Promise.all(comptes.map(async c => {
    const cookie = (await post({ action:'activer', ...c })).headers.get('set-cookie').split(';')[0];
    return {cookie,'x-espace':await (await get('session',cookie)).text()};
  }));
  const appel = (auth,nom='partages',body, type='application/json') => page(new Request(origine+'/gestion/'+nom,{
    method:body ? 'POST':'GET',headers:{origin:origine,'content-type':type,...auth}, body
  }));
  const partager = (auth, lot) => appel(auth,'partages',JSON.stringify(lot));
  const premier = {id:cleSource(film), revision:null, fiche:film};
  const second = {id:cleSource(bis), revision:null, fiche:bis};
  assert.equal((await appel({})).status,401);
  assert.equal((await partager({},[premier])).status,401);
  assert.equal((await partager({...a,origin:'https://example.org'},[premier])).status,403);
  assert.equal((await partager({...a,'x-espace':b['x-espace']},[premier])).status,403);
  assert.equal((await partager(a,[{...premier,fiche:{...film,backdrops:['local:essai']}}])).status,422);
  assert.equal((await partager(a,[{...premier,fiche:{...film,synopsis:''}}])).status,422);
  assert.equal((await partager(a,[{...premier,fiche:{...film,heure:'17:00'}}])).status,409);
  assert.equal((await appel(a,'image','invalide','image/jpeg')).status,415);
  const charge = await appel(a,'image',Buffer.from([255,216,255,1,2,3]),'image/jpeg');
  assert.equal(charge.status,201);
  const lien = await charge.text();
  const chemin = lien.slice('/gestion/'.length);
  assert.equal((await get(chemin,b.cookie)).status,404);
  const avecPhoto = {...premier,fiche:{...film,backdrops:[lien]}};
  assert.equal((await partager(b,[avecPhoto])).status,422);
  assert.deepEqual(await (await appel(b)).json(),[]);
  assert.equal((await partager(a,[avecPhoto,second])).status,200);
  const versions = await (await appel(b)).json();
  assert.equal(versions.length,2);
  assert.equal(versions[0].valide.backdrops[0],lien);
  assert.equal((await get(chemin)).status,401);
  const image = await get(chemin,b.cookie);
  assert.equal(image.headers.get('content-type'),'image/jpeg');
  assert.match(image.headers.get('cache-control'),/no-store/);
  const reprise = {...second,revision:versions[1].revision,fiche:{...bis,titre:'Modifiée'}};
  assert.equal((await partager(b,[reprise,premier])).status,409);
  assert.deepEqual(await (await appel(a)).json(),versions);
  const retours = await Promise.all([partager(a,[reprise]),partager(b,[reprise])]);
  assert.deepEqual(retours.map(r=>r.status).sort(),[200,409]);
  assert.equal((await (await appel(a)).json())[1].valide.titre,'Modifiée');
  const nouvelle = {id:'nouvelle-' + randomUUID(),revision:null,fiche:{...film,heure:'21:00',affiche_url:lien}};
  assert.equal((await partager(b,[nouvelle])).status,200);
  const ajout = (await (await appel(a)).json()).find(s=>s.id===nouvelle.id);
  assert.equal(ajout.valide.heure,'21:00');
  assert.equal(ajout.original,null);
  assert.equal(bis.titre,'Test');
});

test('accès anonyme limité à la connexion, sans pages internes ni stockage', async () => {
  const { get, page, valeurs } = environnement();
  const r = await get();
  assert.match(r.headers.get('cache-control'), /no-store/);
  assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  const html = await r.text();
  assert.match(html, /Connexion/);
  assert.doesNotMatch(html, /editor|@|brouillon/);
  assert.equal((await get('session')).status, 401);
  assert.equal((await get('edition.js')).status, 401);
  assert.equal((await get('index.html')).status, 404);
  assert.equal((await get('programme.json')).status, 404);
  assert.equal((await page(new Request(origine+'/gestion/', {method:'POST'}))).status, 405);
  assert.equal(valeurs.size,0);
});

test('invitation liée à une adresse, date limite et origine contrôlées', async () => {
  const { comptes:[a,b], invitations, post, valeurs } = environnement();
  const activation = {action:'activer', ...a};
  assert.equal((await post(activation,'','https://example.org')).status,403);
  assert.equal((await post({...activation, mot:'court'})).status,400);
  assert.equal((await post({...activation, email:b.email})).status,403);
  invitations[0].fin = '2020-01-01';
  assert.equal((await post(activation)).status,403);
  assert.equal((await post({ action:'entrer', ...a })).status,401);
  assert.equal(valeurs.size,0);
});

test('activation unique, reconnexion, séparation des comptes, rotation, déconnexion et expiration', async () => {
  const { comptes:[a,b], post, get, valeurs, invitations } = environnement();
  const cookie = r => r.headers.get('set-cookie').split(';')[0];
  const r = await post({action:'activer', ...a});
  assert.equal(r.status,204);
  assert.match(r.headers.get('set-cookie'), /^__Host-ccgestion=.*; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=14400$/);
  const ancien = cookie(r);
  const donnees = JSON.stringify([...valeurs]);
  for (const valeur of [a.mot,a.code,ancien.split('.')[1]]) assert.ok(!donnees.includes(valeur));
  assert.equal((await post({action:'activer', ...a, mot:b.mot})).status,409);
  const editeur = await (await get('',ancien)).text();
  assert.ok(editeur.includes(a.email) && !editeur.includes(b.email) && !editeur.includes('%%'));
  assert.equal((await get('edition.js',ancien)).status,200);
  assert.equal((await post({action:'entrer',email:a.email,mot:b.mot})).status,401);
  invitations[0].fin = '2020-01-01';
  const premier = cookie(await post({action:'entrer',email:a.email.toUpperCase(),mot:a.mot}));
  const second = cookie(await post({action:'activer', ...b}));
  assert.equal((await get('session',ancien)).status,401);
  assert.notEqual(await (await get('session',premier)).text(), await (await get('session',second)).text());
  assert.equal((await post({action:'sortir'},premier)).status,204);
  assert.equal((await get('session',premier)).status,401);
  assert.equal((await get('session',second)).status,200);
  const autorisation = invitations.pop();
  assert.equal((await get('session',second)).status,401);
  invitations.push(autorisation);
  for (const {data} of valeurs.values()) if (data.session) data.session.fin = Date.now()-1;
  assert.equal((await get('session',second)).status,401);
});
